'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, Star } from 'lucide-react';
import { usePartners, usePartnerActions } from '@/lib/queries/partners';
import { Input } from '@/components/ui/input';

type Props = {
  type: 'echop' | 'ewash';
  title: string;
  subtitle: string;
};

const STATUS_TABS = ['all', 'active', 'suspended'] as const;
type StatusKey = (typeof STATUS_TABS)[number];

export function PartnersList({ type, title, subtitle }: Props) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusKey>('all');

  const { data, isLoading, error } = usePartners({ type, search, status });
  const rows = data?.rows ?? [];
  const totals = data?.totals ?? { total: 0, active: 0, suspended: 0, open_now: 0 };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">{title}</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {subtitle} · {totals.total} total · {totals.active} active
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Total" value={totals.total} tone="neutral" />
        <StatCard label="Active" value={totals.active} tone="emerald" />
        <StatCard label="Suspended" value={totals.suspended} tone="red" />
        <StatCard label="Open now" value={totals.open_now} tone="blue" />
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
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

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Partner</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3 text-right">Rating</th>
              <th className="px-4 py-3 text-right">Items</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-neutral-500">
                  No partners yet.
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr
                key={p.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {p.logo_url ? (
                      <img
                        src={p.logo_url}
                        alt=""
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E23A2E] text-xs font-bold text-white">
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <Link
                        href={`/admin/partners/${type === 'echop' ? 'vendors' : 'laundry'}/${p.id}`}
                        className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                      >
                        {p.name}
                      </Link>
                      {p.cuisine && (
                        <div className="text-xs text-neutral-500">{p.cuisine}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-neutral-700">
                  {p.lga && p.state ? `${p.lga}, ${p.state}` : '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="inline-flex items-center gap-1 text-neutral-900">
                    <Star className="h-3 w-3 text-amber-500" />
                    {p.rating.toFixed(1)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-neutral-700">
                  {p.menu_item_count}
                </td>
                <td className="px-4 py-3">
                  <StatusPill isActive={p.is_active} openNow={p.open_now} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'emerald' | 'blue' | 'red' | 'neutral';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'blue'
        ? 'text-blue-700'
        : tone === 'red'
          ? 'text-red-700'
          : 'text-neutral-900';
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function StatusPill({ isActive, openNow }: { isActive: boolean; openNow: boolean }) {
  if (!isActive) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium capitalize text-red-700 ring-1 ring-red-200">
        Suspended
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${
        openNow
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          : 'bg-neutral-100 text-neutral-600 ring-neutral-200'
      }`}
    >
      {openNow ? 'Open' : 'Closed'}
    </span>
  );
}
