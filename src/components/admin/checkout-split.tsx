'use client';

// One E-Chop payment and how it was split: the customer's total, fees, Hemera's share,
// and one row per restaurant order with what that restaurant is owed.
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatNaira } from '@/lib/utils';
import { confirmDialog } from '@/lib/confirm';
import type { CheckoutSplit as Split } from '@/lib/admin/checkouts';

// Delivery steps Hemera runs after the restaurants mark their food Ready.
const DELIVERY_STEPS: { status: 'picked_up' | 'out_for_delivery' | 'delivered'; label: string }[] = [
  { status: 'picked_up', label: 'Picked up by rider' },
  { status: 'out_for_delivery', label: 'Out for delivery' },
  { status: 'delivered', label: 'Delivered' },
];

const CANCELLED = /cancel|reject|refund|fail/i;

function statusLabel(s: string | null) {
  const t = String(s ?? '').replace(/[_-]+/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '—';
}

export function CheckoutSplit({ txRef, highlightOrderId }: { txRef: string; highlightOrderId?: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['checkout-split', txRef],
    queryFn: async () => {
      const res = await fetch(`/api/admin/checkouts?tx_ref=${encodeURIComponent(txRef)}`, {
        credentials: 'same-origin',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as Split;
    },
    enabled: !!txRef,
  });

  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  // Sets the same delivery step on every restaurant order of this checkout (not cancelled ones).
  async function setAll(step: (typeof DELIVERY_STEPS)[number]) {
    const targets = (data?.orders ?? []).filter((o) => !CANCELLED.test(String(o.status ?? '')));
    if (targets.length === 0) return;
    const ok = await confirmDialog({
      title: `Mark all as ${step.label.toLowerCase()}?`,
      description: `${targets.length} restaurant order${targets.length === 1 ? '' : 's'} in this checkout will be updated.`,
      confirmLabel: 'Update all',
    });
    if (!ok) return;
    setBusy(true);
    let failed = 0;
    for (const o of targets) {
      const res = await fetch(`/api/admin/orders/${o.id}/status`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: step.status }),
      }).catch(() => null);
      if (!res || !res.ok) failed++;
    }
    setBusy(false);
    await queryClient.invalidateQueries();
    if (failed) toast.error(`${failed} order${failed === 1 ? '' : 's'} could not be updated`);
    else toast.success(`All orders marked ${step.label.toLowerCase()}`);
  }

  if (isLoading) return <div className="text-sm text-neutral-500">Loading payment split…</div>;
  if (error) return <div className="text-sm text-red-600">{(error as Error).message}</div>;
  if (!data || (!data.checkout && data.orders.length === 0 && !data.pending)) return null;

  const c = data.checkout;

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Payment split by restaurant
        </h2>
        {c && (
          <span className="text-xs text-neutral-500">
            Checkout <span className="font-mono">{c.ref}</span> · {c.restaurant_count} restaurant
            {c.restaurant_count === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {data.pending?.status === 'failed' && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          The orders for this payment could not be created automatically: {data.pending.error ?? 'unknown reason'}
        </div>
      )}

      {c && (
        <dl className="mb-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-5">
          <Item label="Customer paid" value={formatNaira(c.paid_kobo)} strong />
          <Item label="Food (all restaurants)" value={formatNaira(c.items_kobo)} />
          <Item label="Delivery fees" value={formatNaira(c.delivery_kobo)} />
          <Item label="Service fee" value={formatNaira(c.service_kobo)} />
          <Item label="Discount" value={c.discount_kobo ? `−${formatNaira(c.discount_kobo)}` : '—'} />
          <Item label={`Commission (${c.commission_percent}%)`} value={formatNaira(c.commission_kobo)} />
          <Item label="Owed to restaurants" value={formatNaira(c.restaurants_kobo)} strong />
          <Item label="Hemera keeps" value={formatNaira(c.platform_kobo)} strong />
          {c.adjust_kobo !== 0 && (
            <Item label="Paid vs expected" value={`${c.adjust_kobo > 0 ? '+' : '−'}${formatNaira(Math.abs(c.adjust_kobo))}`} />
          )}
        </dl>
      )}

      {data.orders.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-500">Update every restaurant order in this checkout:</span>
          {DELIVERY_STEPS.map((step) => (
            <button
              key={step.status}
              type="button"
              onClick={() => setAll(step)}
              disabled={busy}
              className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:border-neutral-300 disabled:opacity-50"
            >
              {step.label}
            </button>
          ))}
        </div>
      )}

      {data.orders.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-neutral-200">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-neutral-50 text-left text-xs uppercase tracking-wider text-neutral-500">
                <th className="px-3 py-2 font-medium">Restaurant order</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Items</th>
                <th className="px-3 py-2 text-right font-medium">Food</th>
                <th className="px-3 py-2 text-right font-medium">Commission</th>
                <th className="px-3 py-2 text-right font-medium">Restaurant gets</th>
                <th className="px-3 py-2 text-right font-medium">Customer paid for this</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.map((o) => (
                <tr
                  key={o.id}
                  className={`border-t border-neutral-100 ${o.id === highlightOrderId ? 'bg-amber-50/60' : ''}`}
                >
                  <td className="px-3 py-2">
                    <Link href={`/admin/orders/${o.id}`} className="font-medium text-neutral-900 hover:underline">
                      {o.restaurant}
                    </Link>
                    <span className="block font-mono text-xs text-neutral-500">{o.ref ?? o.id.slice(0, 8)}</span>
                    {!o.has_partner && (
                      <span className="block text-xs text-amber-700">Not linked to a partner — assign it manually</span>
                    )}
                  </td>
                  <td className="px-3 py-2">{statusLabel(o.status)}</td>
                  <td className="px-3 py-2 text-right">{o.items}</td>
                  <td className="px-3 py-2 text-right">{formatNaira(o.food_kobo)}</td>
                  <td className="px-3 py-2 text-right">{formatNaira(o.commission_kobo)}</td>
                  <td className="px-3 py-2 text-right font-medium">{formatNaira(o.restaurant_gets_kobo)}</td>
                  <td className="px-3 py-2 text-right">{formatNaira(o.customer_share_kobo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Item({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-neutral-500">{label}</dt>
      <dd className={`mt-0.5 ${strong ? 'font-semibold text-neutral-900' : 'text-neutral-800'}`}>{value}</dd>
    </div>
  );
}
