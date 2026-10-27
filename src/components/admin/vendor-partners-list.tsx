'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { usePartnersList, type PartnerType } from '@/lib/queries/vendor-partners';
import { formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';

const STATUS_TABS = ['all', 'active', 'suspended', 'deleted'] as const;
type StatusKey = (typeof STATUS_TABS)[number];

const COPY: Record<PartnerType, { title: string; subtitle: string; empty: string }> = {
  ewash: {
    title: 'E-Wash',
    subtitle: 'Laundry partners approved on Hemera Business',
    empty: 'No E-Wash partners yet. Approve one from Partner Requests.',
  },
  echop: {
    title: 'E-Chop',
    subtitle: 'Food partners approved on Hemera Business',
    empty: 'No E-Chop partners yet. Approve one from Partner Requests.',
  },
};

export function VendorPartnersList({ type }: { type: PartnerType }) {
  const [status, setStatus] = useState<StatusKey>('all');
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = usePartnersList({ type, status, search });

  const rows = data?.rows ?? [];
  const totals = data?.totals ?? { total: 0, active: 0, suspended: 0, open_now: 0 };
  const copy = COPY[type];
  const isEchop = type === 'echop';
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function call(id: string, url: string, method: string, done: string) {
    setBusyId(id);
    try {
      const res = await fetch(url, { method, credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      toast.success(done);
      await qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusyId(null);
    }
  }

  async function restore(p: { id: string; name: string }) {
    const ok = await confirmDialog({
      title: `Restore ${p.name}?`,
      description: 'They can sign in to Hemera Business again. Taking orders stays off until it is switched on.',
      confirmLabel: 'Restore',
    });
    if (ok) await call(p.id, `/api/admin/partners/${p.id}/restore`, 'POST', 'Partner restored');
  }

  async function allowAgain(p: { id: string; name: string; user_id?: string }) {
    const ok = await confirmDialog({
      title: `Let ${p.name} register again?`,
      description: 'This business record was erased by the old Delete button, so it can’t be restored. They will be able to register their business again in Hemera Business (it goes to Partner Requests).',
      confirmLabel: 'Allow',
    });
    if (ok && p.user_id) await call(p.id, `/api/admin/partners/removed/${p.user_id}`, 'DELETE', 'They can register again');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{copy.title}</h1>
        <p className="mt-1 text-sm text-neutral-500">{copy.subtitle}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Partners" value={totals.total} />
        <Stat label="Active" value={totals.active} tone="emerald" />
        {isEchop ? (
          <Stat label="Stores to review" value={totals.stores_pending ?? 0} tone="amber" />
        ) : (
          <Stat label="Accepting orders" value={totals.open_now} tone="emerald" />
        )}
        <Stat label="Suspended" value={totals.suspended} tone="red" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
          {STATUS_TABS.map((s) => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              className={
                status === s
                  ? 'whitespace-nowrap rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium capitalize text-white'
                  : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium capitalize text-neutral-600 hover:bg-neutral-100'
              }
            >
              {s}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Search by business name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Location</th>
              {isEchop && <th className="px-4 py-3">Store</th>}
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Approved</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {!!error && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                  {status === 'deleted' ? 'No deleted partners.' : search || status !== 'all' ? 'No partners match your filters.' : copy.empty}
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-3">
                  {p.removed ? (
                    <span className="flex items-center gap-3 font-medium text-neutral-900">
                      <Avatar name={p.name} url={null} />
                      {p.name}
                    </span>
                  ) : (
                    <Link
                      href={`/admin/partners/${type}/${p.id}`}
                      className="flex items-center gap-3 font-medium text-neutral-900 hover:text-[#E23A2E]"
                    >
                      <Avatar name={p.name} url={p.logo_url} />
                      {p.name}
                    </Link>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{p.phone ?? '—'}</div>
                  <div className="text-xs text-neutral-500">{p.email ?? ''}</div>
                </td>
                <td className="px-4 py-3 text-neutral-700">
                  {p.lga && p.state ? `${p.lga}, ${p.state}` : p.state ?? '—'}
                </td>
                {isEchop && (
                  <td className="px-4 py-3 text-neutral-700">
                    {p.store_status ? (
                      <>
                        <span
                          className={
                            p.store_status === 'pending'
                              ? 'font-medium text-amber-700'
                              : p.store_status === 'approved'
                                ? 'text-emerald-700'
                                : 'capitalize text-red-700'
                          }
                        >
                          {p.store_status === 'pending' ? 'Awaiting review' : p.store_status === 'approved' ? 'Approved' : p.store_status}
                        </span>
                        <span className="text-xs text-neutral-500"> · {p.menu_item_count} items</span>
                      </>
                    ) : (
                      <span className="text-neutral-400">Not set up</span>
                    )}
                  </td>
                )}
                <td className="px-4 py-3">
                  <span
                    className={
                      p.open_now && p.is_active
                        ? 'text-xs font-medium text-emerald-700'
                        : 'text-xs font-medium text-neutral-500'
                    }
                  >
                    {p.open_now && p.is_active ? 'Accepting' : 'Paused'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={p.deleted_at ? 'deleted' : p.status} />
                  {p.deleted_at ? (
                    <div className="mt-1.5">
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => (p.removed ? allowAgain(p) : restore(p))}
                        className="rounded-md border border-neutral-200 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                      >
                        {p.removed ? 'Let them register again' : 'Restore'}
                      </button>
                    </div>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {p.deleted_at ? `Deleted ${formatDate(p.deleted_at)}` : p.approved_at ? formatDate(p.approved_at) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="h-8 w-8 rounded-lg object-cover" />;
  }
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E23A2E]/10 text-xs font-semibold text-[#E23A2E]">
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: 'emerald' | 'red' | 'amber';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'red'
        ? 'text-red-700'
        : tone === 'amber'
          ? 'text-amber-700'
          : 'text-neutral-900';
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'active'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'deleted'
        ? 'bg-neutral-100 text-neutral-600 ring-neutral-300'
      : status === 'pending'
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-red-50 text-red-700 ring-red-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {status}
    </span>
  );
}
