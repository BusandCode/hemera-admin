'use client';

import Link from 'next/link';
import {
  Users,
  ShoppingBag,
  CreditCard,
  Wallet,
  Store,
  Gift,
  ArrowRight,
} from 'lucide-react';
import { useDashboard } from '@/lib/queries/dashboard';
import { formatNaira, formatDate } from '@/lib/utils';

export default function DashboardPage() {
  const { data, isLoading, error } = useDashboard();
  const stats = data?.stats;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Dashboard</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Overview of Hemera platform activity.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {(error as Error).message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Users}
          label="Users"
          value={stats ? String(stats.users) : '—'}
          loading={isLoading}
          href="/admin/users"
        />
        <StatCard
          icon={ShoppingBag}
          label="Orders today"
          value={stats ? String(stats.orders_today) : '—'}
          loading={isLoading}
          href="/admin/orders"
        />
        <StatCard
          icon={CreditCard}
          label="Revenue (30d)"
          value={stats ? formatNaira(stats.revenue_30d_kobo) : '—'}
          loading={isLoading}
          href="/admin/payments"
        />
        <StatCard
          icon={Wallet}
          label="Pending withdrawals"
          value={stats ? String(stats.pending_withdrawals) : '—'}
          loading={isLoading}
          href="/admin/withdrawals"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MiniStat
          icon={Store}
          label="E-Wash partners"
          value={stats ? String(stats.ewash_partners) : '—'}
          href="/admin/partners/laundry"
        />
        <MiniStat
          icon={Store}
          label="E-Chop vendors"
          value={stats ? String(stats.echop_partners) : '—'}
          href="/admin/partners/vendors"
        />
        <MiniStat
          icon={Gift}
          label="Active E-Plans"
          value={stats ? String(stats.eplan_active) : '—'}
          href="/admin/eplan"
        />
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
            Recent orders
          </h2>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#E23A2E] hover:underline"
          >
            View all <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {isLoading && (
          <div className="px-5 py-12 text-center text-sm text-neutral-500">
            Loading…
          </div>
        )}

        {!isLoading && (!data?.recent_orders || data.recent_orders.length === 0) && (
          <div className="px-5 py-12 text-center text-sm text-neutral-500">
            No orders yet.
          </div>
        )}

        {!isLoading && data?.recent_orders && data.recent_orders.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-100 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
                <th className="px-5 py-2.5">Ref</th>
                <th className="px-5 py-2.5">Type</th>
                <th className="px-5 py-2.5 text-right">Amount</th>
                <th className="px-5 py-2.5">Status</th>
                <th className="px-5 py-2.5">Date</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_orders.map((o) => (
                <tr
                  key={o.id}
                  className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
                >
                  <td className="px-5 py-3">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-mono text-xs font-medium text-neutral-900 hover:text-[#E23A2E]"
                    >
                      {o.ref ?? o.id.slice(0, 10)}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-neutral-700">
                    {o.order_type === 'echop' ? 'E-Chop' : 'E-Wash'}
                  </td>
                  <td className="px-5 py-3 text-right font-medium text-neutral-900">
                    {formatNaira(o.total_kobo)}
                  </td>
                  <td className="px-5 py-3">
                    <span className="inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium capitalize text-neutral-700">
                      {o.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-neutral-500">
                    {formatDate(o.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  loading,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  loading: boolean;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-xl border border-neutral-200 bg-white p-5 transition-colors hover:border-neutral-300"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E23A2E]/10">
          <Icon className="h-4 w-4 text-[#E23A2E]" />
        </div>
      </div>
      <p className="mt-3 text-xs font-medium uppercase tracking-wider text-neutral-500">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-neutral-900">
        {loading ? (
          <span className="inline-block h-6 w-16 animate-pulse rounded bg-neutral-100" />
        ) : (
          value
        )}
      </p>
    </Link>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-300"
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-100">
        <Icon className="h-4 w-4 text-neutral-700" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium uppercase tracking-wider text-neutral-500">
          {label}
        </p>
        <p className="mt-0.5 text-lg font-semibold text-neutral-900">{value}</p>
      </div>
    </Link>
  );
}
