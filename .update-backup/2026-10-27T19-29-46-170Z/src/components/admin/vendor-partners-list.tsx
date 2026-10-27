'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { usePartnersList, type PartnerType } from '@/lib/queries/vendor-partners';
import { formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';

const STATUS_TABS = ['all', 'active', 'suspended'] as const;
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
                  {search || status !== 'all' ? 'No partners match your filters.' : copy.empty}
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/partners/${type}/${p.id}`}
                    className="flex items-center gap-3 font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    <Avatar name={p.name} url={p.logo_url} />
                    {p.name}
                  </Link>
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
                  <StatusPill status={p.status} />
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {p.approved_at ? formatDate(p.approved_at) : '—'}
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
