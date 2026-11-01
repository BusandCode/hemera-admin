'use client';

// Our Products orders — kept apart from E-Chop / E-Wash / E-Plan orders.
// New (paid) → Preparing → On the way → Delivered. Cancel refunds the customer's wallet (once).
import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira, formatDateTime } from '@/lib/utils';
import { SHOP_NEXT, SHOP_STATUS_LABEL, type ShopOrder, type ShopOrderStatus } from '@/lib/admin/shop';
import { useShopOrders, useUpdateShopOrder } from '@/lib/queries/shop';

const TABS: { key: 'all' | ShopOrderStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'paid', label: 'New' },
  { key: 'processing', label: 'Preparing' },
  { key: 'shipped', label: 'On the way' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
];

const PILL: Record<ShopOrderStatus, string> = {
  paid: 'bg-blue-50 text-blue-700 ring-blue-200',
  processing: 'bg-amber-50 text-amber-700 ring-amber-200',
  shipped: 'bg-violet-50 text-violet-700 ring-violet-200',
  delivered: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
};

const ACTION_LABEL: Record<ShopOrderStatus, string> = {
  paid: '',
  processing: 'Mark preparing',
  shipped: 'Mark on the way',
  delivered: 'Mark delivered',
  cancelled: 'Cancel & refund',
};

export default function ShopOrdersPage() {
  const [status, setStatus] = useState<'all' | ShopOrderStatus>('all');
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = useShopOrders({ status, search });
  const rows = data?.rows ?? [];
  const counts = data?.counts ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Our Products Orders</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {counts.all ?? 0} orders · {formatNaira(data?.paid_kobo ?? 0)} sold (not counting cancelled)
          </p>
        </div>
        <Link href="/admin/shop-products" className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
          Products
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setStatus(t.key)}
              className={status === t.key
                ? 'whitespace-nowrap rounded-md bg-[#E23A2E] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'}>
              {t.label} <span className="ml-1 opacity-70">{counts[t.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by order #, customer or product"
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-neutral-400" />
        </div>
      </div>

      <div className="space-y-3">
        {isLoading && <p className="text-sm text-neutral-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}
        {!isLoading && !error && rows.length === 0 && (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">No orders here yet.</div>
        )}
        {rows.map((o) => <OrderCard key={o.id} order={o} />)}
      </div>
    </div>
  );
}

function OrderCard({ order: o }: { order: ShopOrder }) {
  const update = useUpdateShopOrder();
  const [open, setOpen] = useState(o.status === 'paid');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');

  async function move(next: ShopOrderStatus) {
    if (next !== 'cancelled') {
      const ok = await confirmDialog({ title: `${ACTION_LABEL[next]}?`, description: `Order #${o.ref}. The customer gets a notification.`, confirmLabel: ACTION_LABEL[next] });
      if (!ok) return;
    }
    try {
      await update.mutateAsync({ id: o.id, status: next, note: next === 'cancelled' ? reason.trim() : undefined });
      toast.success(next === 'cancelled' ? `Order #${o.ref} cancelled. ${formatNaira(o.total_kobo)} refunded to the customer's wallet.` : `Order #${o.ref}: ${SHOP_STATUS_LABEL[next]}`);
      setCancelling(false);
      setReason('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update.');
    }
  }

  const next = SHOP_NEXT[o.status] ?? [];
  return (
    <div className="rounded-xl border border-neutral-200 bg-white">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-4 px-4 py-3 text-left">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-neutral-900">#{o.ref}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${PILL[o.status]}`}>{SHOP_STATUS_LABEL[o.status]}</span>
          </div>
          <p className="truncate text-xs text-neutral-500">
            {o.customer?.name ?? 'Customer'} · {o.item_count} item{o.item_count === 1 ? '' : 's'} · {formatDateTime(o.created_at)}
          </p>
        </div>
        <span className="font-semibold text-neutral-900">{formatNaira(o.total_kobo)}</span>
        {open ? <ChevronUp className="h-4 w-4 text-neutral-400" /> : <ChevronDown className="h-4 w-4 text-neutral-400" />}
      </button>

      {open && (
        <div className="border-t border-neutral-100 px-4 py-4 text-sm">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-wider text-neutral-500">Items</p>
              <ul className="mt-2 space-y-2">
                {o.items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3">
                    {i.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.image_url} alt="" className="h-10 w-10 rounded-lg object-cover" />
                    ) : <div className="h-10 w-10 rounded-lg bg-neutral-100" />}
                    <span className="flex-1 text-neutral-900">{i.qty}× {i.name}</span>
                    <span className="text-neutral-700">{formatNaira(i.price_kobo * i.qty)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex justify-between border-t border-neutral-100 pt-2 font-semibold">
                <span>Total (paid by transfer)</span><span>{formatNaira(o.total_kobo)}</span>
              </div>
              {o.payment_ref && <p className="mt-1 font-mono text-[11px] text-neutral-500">Payment ref {o.payment_ref}</p>}
            </div>
            <div className="space-y-3">
              <Info label="Customer">
                {o.customer?.name ?? '—'}
                <span className="block text-xs text-neutral-500">{[o.customer?.email, o.customer?.phone].filter(Boolean).join(' · ') || '—'}</span>
                <Link href={`/admin/users/${o.user_id}`} className="text-xs text-[#E23A2E] hover:underline">Open profile</Link>
              </Info>
              <Info label="Tracking">
                <ol className="mt-1 space-y-1.5">
                  {(o.status === 'cancelled'
                    ? [['Placed & paid', o.created_at], ['Cancelled', o.cancelled_at]]
                    : [['Placed & paid', o.created_at], ['Preparing', o.processing_at], ['On the way', o.shipped_at], ['Delivered', o.delivered_at]]
                  ).map(([label, at]) => (
                    <li key={label as string} className="flex items-center gap-2 text-xs">
                      <span className={`h-2.5 w-2.5 rounded-full ${at ? (label === 'Cancelled' ? 'bg-red-500' : 'bg-[#255DDE]') : 'border border-neutral-300'}`} />
                      <span className={at ? 'font-medium text-neutral-900' : 'text-neutral-400'}>{label}</span>
                      <span className="ml-auto text-neutral-500">{at ? formatDateTime(at as string) : '—'}</span>
                    </li>
                  ))}
                </ol>
              </Info>
              <Info label="Delivery address">{o.address}</Info>
              {o.notes && <Info label="Customer note">{o.notes}</Info>}
              {o.status === 'cancelled' && (
                <Info label="Cancelled">
                  {o.status_note ?? '—'}
                  {o.refunded_kobo > 0 && <span className="block text-xs text-emerald-700">{formatNaira(o.refunded_kobo)} refunded to wallet</span>}
                </Info>
              )}
            </div>
          </div>

          {next.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
              {next.filter((s) => s !== 'cancelled').map((s) => (
                <button key={s} type="button" disabled={update.isPending} onClick={() => move(s)}
                  className="rounded-lg bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1C2440] disabled:opacity-50">
                  {ACTION_LABEL[s]}
                </button>
              ))}
              {next.includes('cancelled') && !cancelling && (
                <button type="button" onClick={() => setCancelling(true)}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                  Cancel & refund
                </button>
              )}
            </div>
          )}
          {cancelling && (
            <div className="mt-3 rounded-lg bg-red-50 p-3">
              <p className="text-xs text-red-900">The customer gets {formatNaira(o.total_kobo)} back in their wallet and a notification with your reason. This can't be undone.</p>
              <textarea autoFocus rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (the customer sees it)"
                className="mt-2 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-400" />
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={update.isPending || reason.trim().length < 3} onClick={() => move('cancelled')}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50">Cancel order & refund</button>
                <button type="button" onClick={() => { setCancelling(false); setReason(''); }}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-600">Back</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-neutral-500">{label}</p>
      <div className="mt-1 text-neutral-900">{children}</div>
    </div>
  );
}
