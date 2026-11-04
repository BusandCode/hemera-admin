'use client';

// Products partners added or changed. Customers only see a product after it is approved here.
// Reject = the partner sees your reason, fixes the product and saves it to send it again.
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, RefreshCw, XCircle, ImageOff } from 'lucide-react';
import { confirmDialog } from '@/lib/confirm';

type Row = {
  id: string;
  store_id: string;
  name: string;
  description: string | null;
  category: string | null;
  price_kobo: number;
  image_url: string | null;
  in_stock: boolean;
  eta_minutes: number | null;
  review_status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  reviewed_at: string | null;
  review_submitted_at: string | null;
  created_at: string | null;
  store_name: string | null;
  store_status: string | null;
  vendor_id: string | null;
};
type Data = { rows: Row[]; pending: number };

const TABS = [
  { key: 'pending', label: 'Waiting for review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
] as const;

const naira = (k: number) => `₦${(Number(k ?? 0) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export default function ProductReviewsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['product-reviews', tab],
    queryFn: async () => {
      const res = await fetch(`/api/admin/product-reviews?status=${tab}`, { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as Data;
    },
    refetchInterval: 30000,
  });

  async function decide(r: Row, action: 'approve' | 'reject') {
    if (action === 'approve') {
      const ok = await confirmDialog({
        title: `Approve “${r.name}”?`,
        description: 'Customers will see it in the restaurant’s menu and can order it. The partner is notified.',
        confirmLabel: 'Approve',
      });
      if (!ok) return;
    } else if (!reason.trim()) {
      toast.error('Write a short reason. The partner sees it.');
      return;
    }
    setBusy(r.id);
    try {
      const res = await fetch(`/api/admin/product-reviews/${r.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: action === 'reject' ? reason.trim() : undefined }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      toast.success(action === 'approve' ? 'Approved — it is now in Food' : 'Rejected');
      setRejecting(null);
      setReason('');
      await qc.invalidateQueries({ queryKey: ['product-reviews'] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setBusy(null);
    }
  }

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Food Requests</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Food partners added or changed. Customers only see it after you approve it. Approved food moves to Food.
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
            {x.key === 'pending' && (data?.pending ?? 0) > 0 ? (
              <span className="ml-2 rounded-full bg-[#E23A2E] px-1.5 py-0.5 text-[10px] font-semibold text-white">{data?.pending}</span>
            ) : null}
          </button>
        ))}
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{(error as Error).message}</div>}
      {isLoading && <p className="text-sm text-neutral-500">Loading…</p>}
      {!isLoading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-12 text-center text-sm text-neutral-500">
          {tab === 'pending' ? 'Nothing waiting. New food from partners shows up here.' : 'Nothing here yet.'}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <div key={r.id} className="flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white">
            {r.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.image_url} alt="" className="h-44 w-full object-cover" />
            ) : (
              <div className="flex h-44 w-full items-center justify-center bg-neutral-50 text-neutral-400">
                <ImageOff className="h-6 w-6" />
              </div>
            )}
            <div className="flex flex-1 flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-neutral-900">{r.name}</p>
                  <p className="text-xs text-neutral-500">
                    {r.vendor_id ? (
                      <Link href={`/admin/partners/echop/${r.vendor_id}`} className="hover:text-[#E23A2E]">
                        {r.store_name ?? 'Restaurant'}
                      </Link>
                    ) : (
                      r.store_name ?? 'Restaurant'
                    )}
                    {r.category ? ` · ${r.category}` : ''}
                    {r.eta_minutes ? ` · ${r.eta_minutes} min` : ''}
                  </p>
                </div>
                <p className="whitespace-nowrap font-semibold text-neutral-900">{naira(r.price_kobo)}</p>
              </div>
              {r.description ? <p className="text-sm text-neutral-600">{r.description}</p> : (
                <p className="text-sm italic text-neutral-400">No description</p>
              )}
              <p className="text-xs text-neutral-400">
                {r.review_status === 'pending' ? `Sent ${when(r.review_submitted_at ?? r.created_at)}` : `Reviewed ${when(r.reviewed_at)}`}
                {r.store_status && r.store_status !== 'approved' ? ` · store ${r.store_status}` : ''}
              </p>
              {r.review_status === 'rejected' && r.review_note ? (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">Reason: {r.review_note}</p>
              ) : null}

              <div className="mt-auto pt-2">
                {rejecting === r.id ? (
                  <div className="space-y-2">
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={2}
                      maxLength={300}
                      placeholder="Why? e.g. The photo is blurry, please use a clear photo of the dish."
                      className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => { setRejecting(null); setReason(''); }}
                        className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy === r.id}
                        onClick={() => decide(r, 'reject')}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-end gap-2">
                    {r.review_status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busy === r.id}
                        onClick={() => decide(r, 'approve')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                    )}
                    {r.review_status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busy === r.id}
                        onClick={() => { setRejecting(r.id); setReason(''); }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> {r.review_status === 'approved' ? 'Take down' : 'Reject'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
