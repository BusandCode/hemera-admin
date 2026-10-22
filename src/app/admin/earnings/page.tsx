'use client';

// Hemera earnings: the admin wallet. For every delivered order Hemera keeps what the customer
// paid minus what the partner gets (commission + delivery/pickup + service fees − discounts).
// Subscription payments are all Hemera's. Recorded automatically by the database.
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Clock, RefreshCw, Wallet } from 'lucide-react';

type Summary = {
  balance_kobo: number;
  today_kobo: number;
  month_kobo: number;
  range: {
    amount_kobo: number;
    paid_kobo: number;
    partner_kobo: number;
    commission_kobo: number;
    fees_kobo: number;
    discount_kobo: number;
    subscriptions_kobo: number;
    echop_kobo: number;
    ewash_kobo: number;
    count: number;
  };
  in_progress: { amount_kobo: number; count: number };
  partners?: {
    pending_kobo: number;
    earned_kobo: number;
    paid_kobo: number;
    requested_kobo: number;
    requests: number;
  };
  cash?: {
    in_kobo: number;
    partners_paid_kobo: number;
    customers_paid_kobo: number;
    owed_partners_kobo: number;
    customer_wallets_kobo: number;
  };
  daily: { day: string; amount_kobo: number }[];
};

type Row = {
  id: string;
  source: 'echop_order' | 'ewash_order' | 'subscription';
  order_id: string | null;
  ref: string | null;
  customer_paid_kobo: number;
  partner_kobo: number;
  commission_kobo: number;
  fees_kobo: number;
  discount_kobo: number;
  amount_kobo: number;
  earned_at: string;
};

type Data = { summary: Summary; rows: Row[]; total: number; page: number; pageSize: number };

const RANGES = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
];

const SOURCES = [
  { key: 'all', label: 'Everything' },
  { key: 'echop_order', label: 'E-Chop' },
  { key: 'ewash_order', label: 'E-Wash' },
  { key: 'subscription', label: 'Subscriptions' },
];

const SOURCE_LABEL: Record<Row['source'], string> = {
  echop_order: 'E-Chop',
  ewash_order: 'E-Wash',
  subscription: 'Subscription',
};

function naira(kobo: number | null | undefined) {
  const n = Number(kobo ?? 0) / 100;
  const sign = n < 0 ? '−' : '';
  return `${sign}₦${Math.abs(n).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function EarningsPage() {
  const [range, setRange] = useState('30d');
  const [source, setSource] = useState('all');
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['hemera-earnings', range, source, page],
    queryFn: async () => {
      const res = await fetch(`/api/admin/earnings?range=${range}&source=${source}&page=${page}`, { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as Data;
    },
    refetchInterval: 60000,
  });

  const s = data?.summary;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 50)));
  const maxDay = Math.max(1, ...(s?.daily ?? []).map((d) => Number(d.amount_kobo)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Hemera Earnings</h1>
          <p className="mt-1 text-sm text-neutral-500">
            What Hemera keeps after paying partners. Added automatically when an order is delivered.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 hover:border-neutral-300"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{(error as Error).message}</div>
      )}

      {/* Wallet */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl bg-[#0B1020] p-6 text-white lg:col-span-2">
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Wallet className="h-4 w-4" />
            Hemera wallet (all time)
          </div>
          <p className="mt-2 text-4xl font-semibold tracking-tight">{isLoading ? '…' : naira(s?.balance_kobo)}</p>
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/50">Today</p>
              <p className="mt-1 text-lg font-semibold">{naira(s?.today_kobo)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-white/50">This month</p>
              <p className="mt-1 text-lg font-semibold">{naira(s?.month_kobo)}</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs uppercase tracking-wider text-white/50">
                <Clock className="h-3 w-3" /> Coming in
              </p>
              <p className="mt-1 text-lg font-semibold">{naira(s?.in_progress.amount_kobo)}</p>
              <p className="text-xs text-white/50">
                {s?.in_progress.count ?? 0} paid order{s?.in_progress.count === 1 ? '' : 's'} not delivered yet
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <p className="text-sm font-semibold text-neutral-900">Last 14 days</p>
          <div className="mt-4 flex h-32 items-end gap-1.5">
            {(s?.daily ?? []).map((d) => {
              const h = Math.max(2, Math.round((Number(d.amount_kobo) / maxDay) * 100));
              return (
                <div key={d.day} className="group relative flex-1">
                  <div className="w-full rounded-t bg-[#E23A2E]/80 transition-colors group-hover:bg-[#E23A2E]" style={{ height: `${h}%`, minHeight: 2 }} />
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-neutral-900 px-2 py-1 text-[11px] text-white group-hover:block">
                    {new Date(d.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: {naira(d.amount_kobo)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-neutral-400">
            <span>{s?.daily?.[0] ? new Date(s.daily[0].day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}</span>
            <span>Today</span>
          </div>
        </div>
      </div>

      {/* Hemera account: money that really came in and went out */}
      {s?.cash && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-neutral-900">Hemera account (money in − money paid out)</p>
            <p className="text-xs text-neutral-500">Goes down when you approve a partner payout or a customer withdrawal.</p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <CashTile label="In the account" value={naira(s.cash.in_kobo - s.cash.partners_paid_kobo - s.cash.customers_paid_kobo)} strong />
            <CashTile label="Payments received" value={naira(s.cash.in_kobo)} />
            <CashTile label="Paid to partners" value={naira(-s.cash.partners_paid_kobo)} />
            <CashTile label="Paid to customers" value={naira(-s.cash.customers_paid_kobo)} />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <CashTile label="Still owed to partners" value={naira(s.cash.owed_partners_kobo)} muted />
            <CashTile label="In customer wallets (incl. pending withdrawals)" value={naira(s.cash.customer_wallets_kobo)} muted />
          </div>
          {s.partners && (
            <>
              <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-neutral-500">Partners (restaurants & laundries)</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <CashTile label="Pending (orders not delivered yet)" value={naira(s.partners.pending_kobo)} muted />
                <CashTile
                  label="Available in partner wallets"
                  value={naira(Math.max(0, s.partners.earned_kobo - s.partners.paid_kobo - s.partners.requested_kobo))}
                />
                <CashTile
                  label={`Withdrawal requests (${s.partners.requests})`}
                  value={naira(s.partners.requested_kobo)}
                />
                <CashTile label="Paid out to partners" value={naira(s.partners.paid_kobo)} />
              </div>
              {s.partners.requests > 0 && (
                <a href="/admin/partner-payouts" className="mt-2 inline-block text-xs font-medium text-[#E23A2E] hover:underline">
                  Review partner withdrawal requests →
                </a>
              )}
            </>
          )}
        </div>
      )}

      {/* Range */}
      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={() => { setRange(x.key); setPage(1); }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              range === x.key ? 'bg-[#0B1020] text-white' : 'bg-white text-neutral-600 ring-1 ring-neutral-200 hover:ring-neutral-300'
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {/* Entries */}
      <div className="rounded-2xl border border-neutral-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-4">
          <p className="text-sm font-semibold text-neutral-900">Entries</p>
          <div className="flex flex-wrap gap-1.5">
            {SOURCES.map((x) => (
              <button
                key={x.key}
                type="button"
                onClick={() => { setSource(x.key); setPage(1); }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  source === x.key ? 'bg-[#E23A2E]/10 text-[#E23A2E]' : 'text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-neutral-500">
                <th className="px-5 py-3 font-medium">When</th>
                <th className="px-5 py-3 font-medium">Order</th>
                <th className="px-5 py-3 font-medium">Type</th>
                <th className="px-5 py-3 text-right font-medium">Customer paid</th>
                <th className="px-5 py-3 text-right font-medium">Partner gets</th>
                <th className="px-5 py-3 text-right font-medium">Hemera keeps</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-neutral-500">Loading…</td></tr>
              )}
              {!isLoading && (data?.rows.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-neutral-500">
                    Nothing earned {range === 'all' ? 'yet' : `in this period`}. Earnings appear here when an order is delivered.
                  </td>
                </tr>
              )}
              {data?.rows.map((row) => (
                <tr key={row.id} className="border-t border-neutral-100">
                  <td className="whitespace-nowrap px-5 py-3 text-neutral-600">{when(row.earned_at)}</td>
                  <td className="whitespace-nowrap px-5 py-3">
                    {row.order_id ? (
                      <Link href={`/admin/orders/${row.order_id}`} className="font-medium text-neutral-900 hover:text-[#E23A2E]">
                        #{row.ref ?? row.order_id.slice(0, 8)}
                      </Link>
                    ) : (
                      <span className="text-neutral-700">{row.ref ?? '—'}</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-neutral-600">{SOURCE_LABEL[row.source] ?? row.source}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right text-neutral-700">{naira(row.customer_paid_kobo)}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right text-neutral-700">{naira(row.partner_kobo)}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <span className={`font-semibold ${row.amount_kobo < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{naira(row.amount_kobo)}</span>
                    {row.source !== 'subscription' && (
                      <span className="block text-[11px] text-neutral-400">
                        {row.commission_kobo ? `${naira(row.commission_kobo)} commission · ` : ''}
                        {naira(row.fees_kobo)} fees
                        {row.discount_kobo ? ` · ${naira(-row.discount_kobo)} discount` : ''}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-neutral-100 px-5 py-3 text-sm text-neutral-600">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CashTile({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`rounded-xl px-4 py-3 ${strong ? 'bg-[#0B1020] text-white' : 'bg-neutral-50'}`}>
      <p className={`text-xs uppercase tracking-wider ${strong ? 'text-white/60' : 'text-neutral-500'}`}>{label}</p>
      <p className={`mt-1 text-lg font-semibold ${strong ? 'text-white' : muted ? 'text-neutral-600' : 'text-neutral-900'}`}>{value}</p>
    </div>
  );
}
