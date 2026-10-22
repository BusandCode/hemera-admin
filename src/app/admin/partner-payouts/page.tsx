'use client';

// Partner withdrawal requests (Hemera Business). The partner's available balance already went
// down when they asked. "Mark as paid" = you sent the money (Hemera account goes down).
// "Reject" = nothing is sent and the amount goes back to the partner's available balance.
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { confirmDialog } from '@/lib/confirm';

type Row = {
  id: string;
  vendor_id: string;
  partner_name: string;
  partner_kind: 'echop' | 'ewash';
  partner_phone: string | null;
  amount_kobo: number;
  reference: string | null;
  status: string;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  created_at: string | null;
  paid_at: string | null;
};
type Data = { rows: Row[]; totals: { waiting_count: number; waiting_kobo: number; paid_kobo: number; failed_kobo: number } };

const TABS = [
  { key: 'pending', label: 'Waiting' },
  { key: 'paid', label: 'Paid' },
  { key: 'failed', label: 'Rejected' },
  { key: 'all', label: 'All' },
];

const naira = (k: number) => `₦${(k / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export default function PartnerPayoutsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['partner-payouts', tab],
    queryFn: async () => {
      const res = await fetch(`/api/admin/partner-payouts?status=${tab}`, { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as Data;
    },
    refetchInterval: 30000,
  });

  async function act(r: Row, status: 'paid' | 'failed') {
    const bank = [r.bank_name, r.account_number, r.account_name].filter(Boolean).join(' · ') || 'their bank account';
    const ok = await confirmDialog(
      status === 'paid'
        ? {
            title: 'Mark this payout as paid?',
            description: `Only do this after you have sent ${naira(r.amount_kobo)} to ${r.partner_name}\n(${bank}).\nThe partner is notified and the Hemera account goes down.`,
            confirmLabel: 'Yes, I sent it',
          }
        : {
            title: 'Reject this payout?',
            description: `${naira(r.amount_kobo)} goes back to ${r.partner_name}'s available balance. Nothing is sent.`,
            confirmLabel: 'Reject',
            destructive: true,
          },
    );
    if (!ok) return;
    setBusy(r.id);
    try {
      const res = await fetch(`/api/admin/partners/${r.vendor_id}/payouts/${r.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      toast.success(status === 'paid' ? 'Marked as paid' : 'Payout rejected');
      await qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setBusy(null);
    }
  }

  const t = data?.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Partner Withdrawals</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Requests from restaurants and laundries. Send the money, then mark it as paid.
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

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Waiting to be paid" value={t ? naira(t.waiting_kobo) : '…'} sub={t ? `${t.waiting_count} request${t.waiting_count === 1 ? '' : 's'}` : ''} strong />
        <Stat label="Paid to partners" value={t ? naira(t.paid_kobo) : '…'} />
        <Stat label="Rejected" value={t ? naira(t.failed_kobo) : '…'} />
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={() => setTab(x.key)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${
              tab === x.key ? 'bg-[#0B1020] text-white' : 'bg-white text-neutral-600 ring-1 ring-neutral-200 hover:ring-neutral-300'
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{(error as Error).message}</div>}

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-left text-xs uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3 font-medium">Partner</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Send to</th>
              <th className="px-4 py-3 font-medium">Requested</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Loading…</td></tr>
            )}
            {!isLoading && (data?.rows.length ?? 0) === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">No requests here.</td></tr>
            )}
            {data?.rows.map((r) => {
              const open = r.status === 'pending' || r.status === 'processing';
              return (
                <tr key={r.id} className="border-t border-neutral-100 align-top">
                  <td className="px-4 py-3">
                    <Link href={`/admin/partners/${r.partner_kind}/${r.vendor_id}`} className="font-medium text-neutral-900 hover:text-[#E23A2E]">
                      {r.partner_name}
                    </Link>
                    <div className="text-xs text-neutral-500">
                      {r.partner_kind === 'ewash' ? 'E-Wash' : 'E-Chop'}
                      {r.reference ? ` · ${r.reference}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-neutral-900">{naira(r.amount_kobo)}</td>
                  <td className="px-4 py-3">
                    <div className="text-neutral-900">{r.account_name ?? '—'}</div>
                    <div className="text-xs text-neutral-500">
                      {r.bank_name ?? '—'}
                      {r.account_number ? <span className="font-mono"> · {r.account_number}</span> : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-neutral-600">{when(r.created_at)}</td>
                  <td className="px-4 py-3"><Pill status={r.status} /></td>
                  <td className="px-4 py-3">
                    {open ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy === r.id}
                          onClick={() => act(r, 'paid')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Mark as paid
                        </button>
                        <button
                          type="button"
                          disabled={busy === r.id}
                          onClick={() => act(r, 'failed')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    ) : (
                      <span className="block text-right text-xs text-neutral-400">{r.paid_at ? when(r.paid_at) : ''}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl px-4 py-3 ${strong ? 'bg-[#0B1020] text-white' : 'border border-neutral-200 bg-white'}`}>
      <p className={`text-xs uppercase tracking-wider ${strong ? 'text-white/60' : 'text-neutral-500'}`}>{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
      {sub ? <p className={`text-xs ${strong ? 'text-white/60' : 'text-neutral-500'}`}>{sub}</p> : null}
    </div>
  );
}

function Pill({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 ring-amber-200',
    processing: 'bg-blue-50 text-blue-700 ring-blue-200',
    paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    failed: 'bg-red-50 text-red-700 ring-red-200',
  };
  const label: Record<string, string> = { pending: 'Waiting', processing: 'Processing', paid: 'Paid', failed: 'Rejected' };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${map[status] ?? 'bg-neutral-50 text-neutral-600 ring-neutral-200'}`}>
      {label[status] ?? status}
    </span>
  );
}
