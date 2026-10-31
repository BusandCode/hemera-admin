'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSubscriptionsList } from '@/lib/queries/subscriptions';
import {
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_STATUS_STYLES,
  monthsToLabel,
  type CanonicalSubscriptionStatus,
} from '@/lib/subscriptions/status';
import { formatNaira, formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 25;

const STATUS_TABS = ['all', 'active', 'suspended', 'completed', 'pending', 'cancelled'] as const;
type StatusKey = (typeof STATUS_TABS)[number];

export default function SubscribersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusKey>('all');

  const { data, isLoading, error } = useSubscriptionsList({
    page,
    pageSize: PAGE_SIZE,
    search,
    status,
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totals = data?.totals ?? { active: 0, completed: 0, pending: 0, cancelled: 0 };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">E-Wash Subscribers</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {total} {total === 1 ? 'subscription' : 'subscriptions'}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-5">
        <StatCard label="Active" value={totals.active} tone="emerald" />
        <StatCard label="Suspended" value={(totals as { suspended?: number }).suspended ?? 0} tone="amber" />
        <StatCard label="Completed" value={totals.completed} tone="blue" />
        <StatCard label="Pending" value={totals.pending} tone="amber" />
        <StatCard label="Cancelled" value={totals.cancelled} tone="red" />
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
          placeholder="Search by ref, plan, name or email"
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
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Subscriber</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Subscribed</th>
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
                  No subscriptions match your filters.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr
                key={r.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/subscribers/${r.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {r.ref ?? r.id.slice(0, 8)}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{r.user_name ?? '—'}</div>
                  <div className="text-xs text-neutral-500">{r.user_email ?? '—'}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{r.plan_name ?? '—'}</div>
                  <div className="text-xs text-neutral-500">
                    {monthsToLabel(r.duration_months)}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(r.amount_kobo)}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={r.canonical_status} />
                </td>
                <td className="px-4 py-3 text-neutral-500">
                  {formatDate(r.created_at)}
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
  value: number;
  tone: 'emerald' | 'blue' | 'amber' | 'red';
}) {
  const text =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'blue'
        ? 'text-blue-700'
        : tone === 'amber'
          ? 'text-amber-700'
          : 'text-red-700';
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold ${text}`}>{value}</p>
    </div>
  );
}

function StatusPill({ status }: { status: CanonicalSubscriptionStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${SUBSCRIPTION_STATUS_STYLES[status]}`}
    >
      {SUBSCRIPTION_STATUS_LABELS[status]}
    </span>
  );
}
