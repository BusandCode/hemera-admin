'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Power, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { usePartnerDetail, usePartnerDetailActions } from '@/lib/queries/vendor-partners';
import { confirmDialog } from '@/lib/confirm';
import { formatDate, formatNaira } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/admin/vendor-partners-list';
import { PartnerDocuments } from '@/components/admin/partner-documents';
import { FullRecord } from '@/components/admin/full-record';

// Laid out like the Hemera Business app: Home → Orders → Earnings → Store/Services → Profile.
const TABS = ['overview', 'orders', 'earnings', 'store', 'profile'] as const;
type Tab = (typeof TABS)[number];

const STAGE_LABEL: Record<string, string> = {
  new: 'New',
  accepted: 'Accepted',
  'picked-up': 'Picked up',
  processing: 'Processing',
  ready: 'Ready',
  'out-for-delivery': 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export default function PartnerDetailPage() {
  const params = useParams<{ kind: string; id: string }>();
  const router = useRouter();
  const { data, isLoading, error } = usePartnerDetail(params?.id);
  const actions = usePartnerDetailActions(params?.id ?? '');
  const [tab, setTab] = useState<Tab>('overview');
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Partner not found.'}
      </div>
    );

  const { partner, stats, earnings, orders, payouts, bank_accounts, store, products } = data;
  const isEchop = partner.type === 'echop';
  const backHref = `/admin/partners/${partner.type}`;
  const deleted = !!partner.deleted_at;
  const approved = !deleted && (partner.status === 'active' || partner.status === 'suspended');

  async function run<T>(fn: () => Promise<T>, success: string) {
    try {
      await fn();
      toast.success(success);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  async function toggleActive() {
    const next = !partner.is_active;
    const ok = await confirmDialog({
      title: next ? `Reactivate ${partner.name}?` : `Suspend ${partner.name}?`,
      description: next
        ? 'They can sign in and take orders again.'
        : 'They will be hidden from customers and cannot take orders until reactivated.',
      confirmLabel: next ? 'Reactivate' : 'Suspend',
      destructive: !next,
    });
    if (!ok) return;
    await run(() => actions.setActive.mutateAsync(next), next ? 'Partner reactivated' : 'Partner suspended');
  }

  async function toggleAccepting() {
    const next = !partner.open_now;
    const ok = await confirmDialog({
      title: next ? 'Start taking orders?' : 'Stop taking orders?',
      description: next
        ? 'Customers will be able to order from this partner again.'
        : 'Customers won’t be able to order from this partner until it is switched back on. Orders already accepted continue.',
      confirmLabel: next ? 'Start orders' : 'Stop orders',
      destructive: !next,
    });
    if (!ok) return;
    await run(
      () => actions.setAccepting.mutateAsync(next),
      next ? 'Now accepting orders' : 'Stopped accepting orders',
    );
  }

  async function remove() {
    const ok = await confirmDialog({
      title: `Delete ${partner.name}?`,
      description:
        'They can no longer use Hemera Business (they see “Account suspended”) and customers can’t order from them. You can restore them any time from the Deleted tab.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await actions.remove.mutateAsync();
      toast.success('Partner deleted');
      router.push(backHref);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  async function restore() {
    const ok = await confirmDialog({
      title: `Restore ${partner.name}?`,
      description: 'They can sign in to Hemera Business again. Taking orders stays off until it is switched on.',
      confirmLabel: 'Restore',
    });
    if (!ok) return;
    await run(() => actions.restore.mutateAsync(), 'Partner restored');
  }

  async function payout(payoutId: string, status: 'processing' | 'paid' | 'failed', amount: number) {
    const copy = {
      processing: { title: 'Mark as processing?', label: 'Mark processing', done: 'Marked processing' },
      paid: {
        title: `Mark ${formatNaira(amount)} as paid?`,
        label: 'Mark paid',
        done: 'Payout marked paid',
      },
      failed: {
        title: 'Mark this payout as failed?',
        label: 'Mark failed',
        done: 'Payout marked failed',
      },
    }[status];
    const ok = await confirmDialog({
      title: copy.title,
      description:
        status === 'paid'
          ? 'Only do this after the money has reached their bank account.'
          : status === 'failed'
            ? 'The amount goes back to their available balance so they can request again.'
            : 'Use this when the transfer has been started.',
      confirmLabel: copy.label,
      destructive: status === 'failed',
    });
    if (!ok) return;
    await run(() => actions.setPayoutStatus.mutateAsync({ payoutId, status }), copy.done);
  }

  async function reviewStore(action: 'approve' | 'reject' | 'suspend') {
    if (action === 'reject' && rejectReason.trim().length < 3) {
      toast.error('Give the partner a reason (at least 3 characters).');
      return;
    }
    const copy = {
      approve: {
        title: `Approve ${store?.name ?? 'this store'}?`,
        description: 'It becomes visible to customers, and the partner can add products and receive orders. They get a notification.',
        label: 'Approve store',
        done: 'Store approved',
      },
      reject: {
        title: 'Reject this store?',
        description: 'The partner sees your reason and can edit and resubmit the store.',
        label: 'Reject store',
        done: 'Store rejected',
      },
      suspend: {
        title: 'Suspend this store?',
        description: 'It is hidden from customers and cannot take orders until you approve it again.',
        label: 'Suspend store',
        done: 'Store suspended',
      },
    }[action];
    const ok = await confirmDialog({
      title: copy.title,
      description: copy.description,
      confirmLabel: copy.label,
      destructive: action !== 'approve',
    });
    if (!ok) return;
    try {
      await actions.reviewStore.mutateAsync({ action, reason: action === 'reject' ? rejectReason.trim() : undefined });
      toast.success(copy.done);
      setRejecting(false);
      setRejectReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  const tabLabel: Record<Tab, string> = {
    overview: 'Home',
    orders: `Orders (${stats.total})`,
    earnings: 'Earnings',
    store: isEchop ? (store?.status === 'pending' ? 'Store & menu •' : 'Store & menu') : 'Services',
    profile: 'Profile',
  };

  return (
    <div className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        {partner.kind_label} partners
      </Link>

      {/* Header — like BusinessHeader in the partner app */}
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {partner.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={partner.logo_url} alt="" className="h-14 w-14 rounded-xl object-cover" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#E23A2E]/10 text-lg font-semibold text-[#E23A2E]">
                {partner.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-neutral-900">{partner.name}</h1>
                <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                  {partner.kind_label}
                </span>
                <StatusPill status={deleted ? 'deleted' : partner.status} />
              </div>
              <p className="mt-1 text-sm text-neutral-500">
                {partner.owner_name ?? '—'}
                {partner.lga && partner.state ? ` · ${partner.lga}, ${partner.state}` : ''}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                {partner.open_now && partner.is_active ? (
                  <span className="font-medium text-emerald-700">● Accepting orders</span>
                ) : (
                  <span className="font-medium text-neutral-500">● Not accepting orders</span>
                )}
              </p>
            </div>
          </div>

          {approved && (
            <div className="flex flex-wrap gap-2">
              {partner.is_active && (
                <Button variant="outline" size="sm" onClick={toggleAccepting} disabled={actions.setAccepting.isPending}>
                  {partner.open_now ? 'Stop accepting orders' : 'Accept orders'}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={toggleActive}
                disabled={actions.setActive.isPending}
                className={
                  partner.is_active
                    ? 'border-red-200 text-red-700 hover:bg-red-50'
                    : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                }
              >
                <Power className="mr-1.5 h-3.5 w-3.5" />
                {partner.is_active ? 'Suspend' : 'Reactivate'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={remove}
                disabled={actions.remove.isPending}
                className="border-neutral-200 text-neutral-600 hover:bg-neutral-50"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          )}
        </div>

        {deleted && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <p className="text-sm text-red-800">
              Deleted on {formatDate(partner.deleted_at as string)}. In Hemera Business they see “Account suspended”,
              and customers can’t order from them.
            </p>
            <Button size="sm" onClick={restore} disabled={actions.restore.isPending}>
              Restore partner
            </Button>
          </div>
        )}

        <PartnerDocuments vendorId={partner.id} />

        <div className="mt-6 flex gap-1 overflow-x-auto border-b border-neutral-100">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={
                tab === t
                  ? '-mb-px whitespace-nowrap border-b-2 border-[#E23A2E] px-3 py-2 text-sm font-medium text-neutral-900'
                  : '-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm text-neutral-500 hover:text-neutral-900'
              }
            >
              {tabLabel[t]}
            </button>
          ))}
        </div>
      </div>

      {isEchop && store?.status === 'pending' && tab !== 'store' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm text-amber-800">
            <strong>{store.name}</strong> is waiting for store review.
          </p>
          <Button size="sm" variant="outline" onClick={() => setTab('store')}>
            Review store
          </Button>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="New orders" value={String(stats.new)} />
            <Stat label="In progress" value={String(stats.active)} />
            <Stat label="Delivered" value={String(stats.delivered)} tone="emerald" />
            <Stat label="Available balance" value={formatNaira(earnings.availableKobo)} />
          </div>
          <Card title="Recent orders">
            <OrdersTable orders={orders.slice(0, 5)} empty="No orders yet." />
          </Card>
        </div>
      )}

      {tab === 'orders' && (
        <Card title="Orders" note={stats.total > 20 ? 'Latest 20 shown' : undefined}>
          <OrdersTable orders={orders} empty="No orders yet." />
        </Card>
      )}

      {tab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total earned" value={formatNaira(earnings.earnedKobo)} />
            <Stat label="Available" value={formatNaira(earnings.availableKobo)} tone="emerald" />
            <Stat label="Pending payout" value={formatNaira(earnings.pendingKobo)} tone="amber" />
            <Stat label="Paid out" value={formatNaira(earnings.paidOutKobo)} />
          </div>

          <Card title="Payout requests">
            {payouts.length === 0 ? (
              <p className="py-3 text-sm text-neutral-500">No payout requests yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-neutral-500">
                    <th className="py-2">Reference</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Bank</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Requested</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => {
                    const st = p.status.toLowerCase();
                    return (
                      <tr key={p.id} className="border-t border-neutral-100">
                        <td className="py-2.5 font-mono text-xs">{p.reference ?? '—'}</td>
                        <td className="py-2.5 font-medium">{formatNaira(p.amount_kobo)}</td>
                        <td className="py-2.5 text-xs text-neutral-600">{p.bank ?? '—'}</td>
                        <td className="py-2.5">
                          <PayoutPill status={st} />
                        </td>
                        <td className="py-2.5 text-xs text-neutral-500">{formatDate(p.created_at)}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1.5">
                            {st === 'pending' && (
                              <Button size="sm" variant="outline" onClick={() => payout(p.id, 'processing', p.amount_kobo)}>
                                Processing
                              </Button>
                            )}
                            {(st === 'pending' || st === 'processing') && (
                              <>
                                <Button
                                  size="sm"
                                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                                  onClick={() => payout(p.id, 'paid', p.amount_kobo)}
                                >
                                  Paid
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-red-200 text-red-700 hover:bg-red-50"
                                  onClick={() => payout(p.id, 'failed', p.amount_kobo)}
                                >
                                  Failed
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>

          <Card title="Payout account">
            {bank_accounts.length === 0 ? (
              <p className="py-3 text-sm text-neutral-500">No bank account added yet.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {bank_accounts.map((b) => (
                  <li key={b.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-neutral-900">{b.account_name}</p>
                      <p className="text-xs text-neutral-500">
                        {b.bank_name} · {b.account_number}
                      </p>
                    </div>
                    {b.is_default && <span className="text-xs text-emerald-700">Default</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === 'store' && isEchop && (
        <div className="space-y-6">
          <Card title="Store">
            {!store ? (
              <p className="py-3 text-sm text-neutral-500">
                This partner hasn&apos;t created their store yet.
              </p>
            ) : (
              <>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-lg bg-neutral-50 p-4">
                <div>
                  <StoreStatusPill status={store.status ?? 'pending'} />
                  <p className="mt-2 text-xs text-neutral-500">
                    {store.submitted_at ? `Submitted ${formatDate(store.submitted_at)}` : ''}
                    {store.reviewed_at ? ` · Reviewed ${formatDate(store.reviewed_at)}` : ''}
                  </p>
                  {store.status === 'rejected' && store.rejection_reason && (
                    <p className="mt-2 text-sm text-red-700">Reason given: {store.rejection_reason}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {store.status !== 'approved' && (
                    <Button
                      size="sm"
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                      onClick={() => reviewStore('approve')}
                      disabled={actions.reviewStore.isPending}
                    >
                      Approve store
                    </Button>
                  )}
                  {(store.status === 'pending' || store.status === 'approved') && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setRejecting((v) => !v)}
                      disabled={actions.reviewStore.isPending}
                    >
                      Reject
                    </Button>
                  )}
                  {store.status === 'approved' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => reviewStore('suspend')}
                      disabled={actions.reviewStore.isPending}
                    >
                      Suspend
                    </Button>
                  )}
                </div>
                {rejecting && (
                  <div className="w-full">
                    <textarea
                      className="mt-1 w-full rounded-lg border border-red-200 bg-white p-2 text-sm"
                      rows={3}
                      placeholder="What should the partner fix? They will see this."
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                    <div className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        className="bg-red-600 text-white hover:bg-red-700"
                        onClick={() => reviewStore('reject')}
                        disabled={actions.reviewStore.isPending}
                      >
                        Confirm rejection
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { setRejecting(false); setRejectReason(''); }}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
              <div className="mb-4">
                <p className="mb-2 text-xs uppercase tracking-wider text-neutral-500">Cover photo</p>
                {store.cover_url ? (
                  <img
                    src={store.cover_url}
                    alt={`${store.name ?? 'Store'} cover`}
                    className="h-44 w-full max-w-xl rounded-xl object-cover"
                  />
                ) : (
                  <p className="text-sm text-neutral-500">
                    No cover photo yet. Customers see the first product photo instead.
                  </p>
                )}
              </div>
              <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Store name">{store.name ?? '—'}</Field>
                <Field label="Followers">{(store.followers ?? 0).toLocaleString()} customer{store.followers === 1 ? '' : 's'} (favourites)</Field>
                <Field label="Hours">{store.hours ?? '—'}</Field>
                <Field label="Address">{store.address ?? '—'}</Field>
                <Field label="Cuisine">{(store.cuisines ?? []).join(' · ') || '—'}</Field>
                <Field label="Price range">{store.price_level ?? '—'}</Field>
                <Field label="Logo">
                  {store.logo_url ? (
                    <img src={store.logo_url} alt="" className="mt-1 h-12 w-12 rounded-full object-cover" />
                  ) : (
                    '—'
                  )}
                </Field>
                {store.description && <Field label="Description">{store.description}</Field>}
              </div>
              </>
            )}
          </Card>
          <Card title={`Menu (${products.length})`}>
            <MenuList products={products} />
          </Card>
        </div>
      )}

      {tab === 'store' && !isEchop && (
        <Card title="Services">
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <Field label="Accepting orders">
              {partner.open_now && partner.is_active ? 'Yes' : 'No'}
            </Field>
            <Field label="Service area">
              {partner.lga && partner.state ? `${partner.lga}, ${partner.state}` : '—'}
            </Field>
          </div>
          <p className="mt-4 text-xs text-neutral-500">
            E-Wash partners take orders from the shared E-Wash queue. Prices come from Pricing.
          </p>
        </Card>
      )}

      {tab === 'profile' && (
        <Card title="Business information">
          <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Business name">{partner.name}</Field>
            <Field label="Business type">{partner.kind_label}</Field>
            <Field label="Owner">{partner.owner_name ?? '—'}</Field>
            <Field label="Business phone">{partner.phone ?? '—'}</Field>
            <Field label="Business email">{partner.email ?? '—'}</Field>
            <Field label="Login email">{partner.login_email ?? '—'}</Field>
            <Field label="Address">{partner.address ?? '—'}</Field>
            <Field label="State / LGA">
              {partner.lga && partner.state ? `${partner.lga}, ${partner.state}` : '—'}
            </Field>
            <Field label="Applied">{formatDate(partner.created_at)}</Field>
            <Field label="Approved">{partner.approved_at ? formatDate(partner.approved_at) : '—'}</Field>
            {partner.rejection_reason && (
              <Field label="Rejection reason">{partner.rejection_reason}</Field>
            )}
          </div>
        </Card>
      )}

      {tab === 'profile' && partner.user_id && (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">Full record</h2>
            <p className="text-xs text-neutral-500">
              Everything saved for this partner&apos;s account: business, store, bank accounts, payouts, products,
              orders, and their customer-app data if they also order.
            </p>
          </div>
          <FullRecord userId={partner.user_id} />
        </div>
      )}
    </div>
  );
}

function OrdersTable({
  orders,
  empty,
}: {
  orders: { id: string; ref: string | null; stage: string; total_kobo: number; created_at: string }[];
  empty: string;
}) {
  if (orders.length === 0) return <p className="py-3 text-sm text-neutral-500">{empty}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wider text-neutral-500">
          <th className="py-2">Order</th>
          <th className="py-2">Status</th>
          <th className="py-2">Total</th>
          <th className="py-2">Date</th>
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id} className="border-t border-neutral-100">
            <td className="py-2.5">
              <Link href={`/admin/orders/${o.id}`} className="font-mono text-xs text-neutral-900 hover:text-[#E23A2E]">
                {o.ref ?? o.id.slice(0, 8)}
              </Link>
            </td>
            <td className="py-2.5 text-neutral-700">{STAGE_LABEL[o.stage] ?? o.stage}</td>
            <td className="py-2.5 font-medium">{formatNaira(o.total_kobo)}</td>
            <td className="py-2.5 text-xs text-neutral-500">{formatDate(o.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MenuList({
  products,
}: {
  products: { id: string; name: string; category: string; price_kobo: number; in_stock: boolean }[];
}) {
  if (products.length === 0)
    return <p className="py-3 text-sm text-neutral-500">No menu items yet.</p>;
  const groups = new Map<string, typeof products>();
  for (const p of products) groups.set(p.category, [...(groups.get(p.category) ?? []), p]);
  return (
    <div className="space-y-4">
      {Array.from(groups.entries()).map(([cat, items]) => (
        <div key={cat}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500">
            {cat} ({items.length})
          </p>
          <ul className="divide-y divide-neutral-100">
            {items.map((i) => (
              <li key={i.id} className="flex items-center justify-between py-2">
                <span className="text-sm text-neutral-900">{i.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-neutral-700">{formatNaira(i.price_kobo)}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${
                      i.in_stock
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-neutral-100 text-neutral-600 ring-neutral-200'
                    }`}
                  >
                    {i.in_stock ? 'In stock' : 'Out of stock'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">{title}</h2>
        {note && <span className="text-xs text-neutral-400">{note}</span>}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'emerald' | 'amber' }) {
  const color =
    tone === 'emerald' ? 'text-emerald-700' : tone === 'amber' ? 'text-amber-700' : 'text-neutral-900';
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-neutral-500">{label}</p>
      <p className="mt-1 text-neutral-900">{children}</p>
    </div>
  );
}

function StoreStatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    pending: { label: 'Awaiting review', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
    approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
    suspended: { label: 'Suspended', cls: 'bg-red-50 text-red-700 ring-red-200' },
  };
  const m = map[status] ?? { label: status, cls: 'bg-neutral-100 text-neutral-600 ring-neutral-200' };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${m.cls}`}>{m.label}</span>
  );
}

function PayoutPill({ status }: { status: string }) {
  const styles =
    status === 'paid'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'failed'
        ? 'bg-red-50 text-red-700 ring-red-200'
        : status === 'processing'
          ? 'bg-blue-50 text-blue-700 ring-blue-200'
          : 'bg-amber-50 text-amber-700 ring-amber-200';
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}>
      {status}
    </span>
  );
}
