'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { usePaymentsList } from '@/lib/queries/payments';
import { formatNaira, formatDateTime } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 25;

const STATUS_TABS = ['all', 'success', 'pending', 'failed'] as const;
const PURPOSE_TABS = ['all', 'funding', 'echop', 'ewash', 'subscription', 'eplan'] as const;

type StatusKey = (typeof STATUS_TABS)[number];
type PurposeKey = (typeof PURPOSE_TABS)[number];

export default function PaymentsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusKey>('all');
  const [purpose, setPurpose] = useState<PurposeKey>('all');

  const { data, isLoading, error } = usePaymentsList({
    page,
    pageSize: PAGE_SIZE,
    search,
    status,
    purpose,
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totals = data?.totals ?? {
    success_kobo: 0,
    pending_kobo: 0,
    failed_kobo: 0,
  };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Payments</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {total} {total === 1 ? 'payment' : 'payments'} across all services
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Successful" value={formatNaira(totals.success_kobo)} tone="emerald" />
        <SummaryCard label="Pending" value={formatNaira(totals.pending_kobo)} tone="amber" />
        <SummaryCard label="Failed" value={formatNaira(totals.failed_kobo)} tone="red" />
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Search by reference or title"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <select
          value={purpose}
          onChange={(e) => {
            setPurpose(e.target.value as PurposeKey);
            setPage(1);
          }}
          className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm"
        >
          <option value="all">All purposes</option>
          <option value="funding">Wallet funding</option>
          <option value="echop">E-Chop</option>
          <option value="ewash">E-Wash</option>
          <option value="subscription">Subscription</option>
          <option value="eplan">E-Plan</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Purpose</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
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
                  No payments match your filters.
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
                    href={`/admin/payments/${p.id}`}
                    className="font-mono text-xs font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {p.tx_ref ?? p.id.slice(0, 12)}
                  </Link>
                  {p.title && (
                    <div className="mt-0.5 text-xs text-neutral-500">{p.title}</div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{p.user_name ?? '—'}</div>
                  <div className="text-xs text-neutral-500">{p.user_email ?? '—'}</div>
                </td>
                <td className="px-4 py-3 text-neutral-700 capitalize">
                  {p.purpose ?? '—'}
                </td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(p.amount_kobo)}
                </td>
                <td className="px-4 py-3">
                  <PaymentStatusPill status={p.status} />
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {formatDateTime(p.created_at)}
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

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'emerald' | 'amber' | 'red';
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-700 bg-emerald-50 ring-emerald-200'
      : tone === 'amber'
        ? 'text-amber-700 bg-amber-50 ring-amber-200'
        : 'text-red-700 bg-red-50 ring-red-200';

  return (
    <div className={`rounded-xl border border-neutral-200 bg-white p-5`}>
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
        {label}
      </p>
      <p className={`mt-2 text-xl font-semibold ${tone === 'emerald' ? 'text-emerald-700' : tone === 'amber' ? 'text-amber-700' : 'text-red-700'}`}>
        {value}
      </p>
    </div>
  );
}

function PaymentStatusPill({ status }: { status: string }) {
  const styles =
    status === 'success'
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
