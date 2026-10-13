'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import { useEplansList } from '@/lib/queries/eplan';
import { formatNaira, formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 25;
const STATUS_TABS = ['all', 'active', 'cancelled', 'completed'] as const;
type StatusKey = (typeof STATUS_TABS)[number];

export default function EPlanPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusKey>('all');

  const { data, isLoading, error } = useEplansList({
    page,
    pageSize: PAGE_SIZE,
    search,
    status,
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totals = data?.totals ?? {
    active_count: 0,
    active_locked_kobo: 0,
    active_balance_kobo: 0,
  };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">E-Plan</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {total} {total === 1 ? 'plan' : 'plans'} · {totals.active_count} active
          </p>
        </div>
        <Link href="/admin/eplan/wallet">
          <Button variant="outline">
            <Wallet className="mr-2 h-4 w-4" />
            E-Plan Wallet
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active plans" value={String(totals.active_count)} tone="emerald" />
        <StatCard label="Locked (active)" value={formatNaira(totals.active_locked_kobo)} tone="blue" />
        <StatCard label="Remaining balance" value={formatNaira(totals.active_balance_kobo)} tone="amber" />
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {STATUS_TABS.map((s) => (
          <button
            key={s}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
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
          placeholder="Search by user, plan name or id"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-9"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3 text-right">Locked</th>
              <th className="px-4 py-3 text-right">Balance</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ends</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  No E-Plans match your filters.
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr
                key={p.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/eplan/${p.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {p.plan_name}
                  </Link>
                  <div className="text-xs text-neutral-500">
                    {p.meals_min}–{p.meals_max} meals
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{p.user_name ?? '—'}</div>
                  <div className="text-xs text-neutral-500">{p.user_email ?? '—'}</div>
                </td>
                <td className="px-4 py-3 text-right text-neutral-900">
                  {formatNaira(p.locked_amount_kobo)}
                </td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(p.balance_kobo)}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={p.status} />
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {formatDate(p.ends_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-neutral-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'emerald' | 'blue' | 'amber';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'blue'
        ? 'text-blue-700'
        : 'text-amber-700';
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
        {label}
      </p>
      <p className={`mt-2 text-xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'active'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'cancelled'
        ? 'bg-red-50 text-red-700 ring-red-200'
        : 'bg-blue-50 text-blue-700 ring-blue-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {status}
    </span>
  );
}
