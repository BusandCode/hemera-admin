'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useEplanWallet } from '@/lib/queries/eplan';
import { formatNaira, formatDate } from '@/lib/utils';

export default function EPlanWalletPage() {
  const { data, isLoading, error } = useEplanWallet();

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return <div className="text-sm text-red-600">{(error as Error)?.message}</div>;

  const { rows, totals } = data;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/eplan"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to E-Plans
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">E-Plan Wallet</h1>
        <p className="mt-1 text-sm text-neutral-500">
          All funded E-Plan balances across active plans
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Funded users" value={String(totals.funded_users)} tone="blue" />
        <StatCard label="Total locked" value={formatNaira(totals.total_locked_kobo)} tone="emerald" />
        <StatCard label="Total balance" value={formatNaira(totals.total_balance_kobo)} tone="amber" />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3 text-right">Locked</th>
              <th className="px-4 py-3 text-right">Balance</th>
              <th className="px-4 py-3 text-right">Spent</th>
              <th className="px-4 py-3">Ends</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  No funded E-Plan wallets yet.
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
                    {p.user_name ?? '—'}
                  </Link>
                  <div className="text-xs text-neutral-500">{p.user_email ?? '—'}</div>
                </td>
                <td className="px-4 py-3 text-neutral-700">{p.plan_name}</td>
                <td className="px-4 py-3 text-right text-neutral-900">
                  {formatNaira(p.locked_amount_kobo)}
                </td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(p.balance_kobo)}
                </td>
                <td className="px-4 py-3 text-right text-neutral-700">
                  {formatNaira(p.spent_kobo)}
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {formatDate(p.ends_at)}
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
      <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}
