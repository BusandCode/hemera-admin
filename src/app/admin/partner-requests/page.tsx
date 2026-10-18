'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useVendorApplications } from '@/lib/queries/vendor-applications';
import { formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 25;
const STATUS_TABS = ['all', 'review', 'approved', 'rejected'] as const;
const TYPE_TABS = ['all', 'echop', 'ewash'] as const;
type StatusKey = (typeof STATUS_TABS)[number];
type TypeKey = (typeof TYPE_TABS)[number];

export default function PartnerRequestsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusKey>('all');
  const [type, setType] = useState<TypeKey>('all');

  const { data, isLoading, error } = useVendorApplications({
    page,
    pageSize: PAGE_SIZE,
    search,
    status,
    type,
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totals = data?.totals ?? { review: 0, approved: 0, rejected: 0 };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Partner Requests</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {total} {total === 1 ? 'application' : 'applications'} · {totals.review} under review
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Under review" value={totals.review} tone="amber" />
        <StatCard label="Approved" value={totals.approved} tone="emerald" />
        <StatCard label="Rejected" value={totals.rejected} tone="red" />
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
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
              {s === 'review' ? 'Under review' : s}
            </button>
          ))}
        </div>

        <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
          {TYPE_TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setType(t);
                setPage(1);
              }}
              className={
                type === t
                  ? 'whitespace-nowrap rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white'
                  : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
              }
            >
              {t === 'all' ? 'All' : t === 'echop' ? 'E-Chop' : 'E-Wash'}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Search by business name, email or phone"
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
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Applicant</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Submitted</th>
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
                  No applications match your filters.
                </td>
              </tr>
            )}
            {rows.map((a) => (
              <tr
                key={a.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/partner-requests/${a.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {a.store_name}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{a.applicant_name}</div>
                  <div className="text-xs text-neutral-500">{a.email ?? a.phone ?? '—'}</div>
                </td>
                <td className="px-4 py-3 text-neutral-700">
                  {a.type === 'echop' ? 'E-Chop' : 'E-Wash'}
                </td>
                <td className="px-4 py-3 text-neutral-700">
                  {a.lga && a.state ? `${a.lga}, ${a.state}` : '—'}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={a.status} />
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {formatDate(a.created_at)}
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
  tone: 'emerald' | 'amber' | 'red';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'amber'
        ? 'text-amber-700'
        : 'text-red-700';
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'approved'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'review'
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-red-50 text-red-700 ring-red-200';
  const label = status === 'review' ? 'Under review' : status;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {label}
    </span>
  );
}
