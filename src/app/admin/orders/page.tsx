'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useOrdersList } from '@/lib/queries/orders';
import { stepLabel } from '@/lib/orders/admin-steps';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  orderTypeLabel,
  CANONICAL_ORDER_STATUSES,
  type CanonicalOrderStatus,
} from '@/lib/orders/status';
import { formatNaira, formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AutoRefresh } from '@/components/admin/auto-refresh';

const PAGE_SIZE = 25;

const TYPE_TABS = [
  { key: 'all', label: 'All' },
  { key: 'echop', label: 'E-Chop' },
  { key: 'ewash', label: 'E-Wash' },
  { key: 'eplan', label: 'E-Plan' },
  { key: 'pay_per_order', label: 'Pay Per Order' },
] as const;

type TypeKey = (typeof TYPE_TABS)[number]['key'];

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeKey>('all');
  const [status, setStatus] = useState<'all' | CanonicalOrderStatus>('all');

  const { data, isLoading, error } = useOrdersList({
    page,
    pageSize: PAGE_SIZE,
    search,
    type,
    status,
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <AutoRefresh match={['order', 'checkout']} />
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Orders</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {total} {total === 1 ? 'order' : 'orders'}
          </p>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {TYPE_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setType(t.key);
              setPage(1);
            }}
            className={
              type === t.key
                ? 'whitespace-nowrap rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Search by ref, user name or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as any);
            setPage(1);
          }}
          className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm"
        >
          <option value="all">All statuses</option>
          {CANONICAL_ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Type · Partner</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Placed</th>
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
                  No orders match your filters.
                </td>
              </tr>
            )}
            {rows.map((o) => (
              <tr
                key={o.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {o.ref ?? o.id.slice(0, 8)}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{o.user_name ?? '—'}</div>
                  <div className="text-xs text-neutral-500">{o.user_email ?? '—'}</div>
                </td>
                <td className="px-4 py-3 text-neutral-700">
                  {orderTypeLabel(o.order_type)}
                  <div className="text-xs text-neutral-500">
                    {(o as any).partner_name ?? (o.order_type === 'ewash' ? 'No laundry yet' : '')}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(o.total_kobo)}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={o.canonical_status} />
                </td>
                <td className="px-4 py-3 text-neutral-500">
                  {formatDate(o.created_at)}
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

function StatusPill({ status }: { status: CanonicalOrderStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${ORDER_STATUS_STYLES[status] ?? 'bg-blue-50 text-blue-700 ring-blue-200'}`}
    >
      {stepLabel(status)}
    </span>
  );
}
