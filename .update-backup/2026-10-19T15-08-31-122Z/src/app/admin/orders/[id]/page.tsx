'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useOrderDetail, useUpdateOrderStatus } from '@/lib/queries/orders';
import { confirmDialog } from '@/lib/confirm';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  orderTypeLabel,
  CANONICAL_ORDER_STATUSES,
  type CanonicalOrderStatus,
} from '@/lib/orders/status';
import { formatNaira, formatDateTime } from '@/lib/utils';
import { CheckoutSplit } from '@/components/admin/checkout-split';
import { Button } from '@/components/ui/button';

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useOrderDetail(params?.id);
  const updateStatus = useUpdateOrderStatus(params?.id ?? '');
  const [error_, setActionError] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Order not found.'}
      </div>
    );

  const { order } = data;
  const current = order.canonical_status;

  async function handleChange(next: CanonicalOrderStatus) {
    if (next === current) return;
    const ok = await confirmDialog({
      title: `Change status to ${ORDER_STATUS_LABELS[next]}?`,
      description: `"${order.ref ?? order.id.slice(0, 8)}" will be marked as ${ORDER_STATUS_LABELS[next].toLowerCase()}.`,
      confirmLabel: 'Change status',
    });
    if (!ok) return;
    setActionError('');
    try {
      await updateStatus.mutateAsync(next);
      toast.success(`Order marked as ${ORDER_STATUS_LABELS[next]}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/orders"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to orders
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-neutral-900">
                {order.ref ?? order.id.slice(0, 8)}
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${ORDER_STATUS_STYLES[current]}`}
              >
                {ORDER_STATUS_LABELS[current]}
              </span>
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              {orderTypeLabel(order.order_type)} · {formatDateTime(order.created_at)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-neutral-500">Total</p>
            <p className="text-2xl font-semibold text-neutral-900">
              {formatNaira(order.total_kobo)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Customer">
            {order.user_name ?? '—'}
            <span className="block text-xs text-neutral-500">
              {order.user_email ?? '—'}
            </span>
          </Field>
          {order.slot && <Field label="Time slot">{order.slot}</Field>}
          {order.address && <Field label="Address">{order.address}</Field>}
          {order.payment_method && (
            <Field label="Payment method">{order.payment_method}</Field>
          )}
          <Field label="Raw status">
            <span className="font-mono text-xs">{order.status}</span>
          </Field>
        </div>
      </div>

      {(order.metadata as any)?.checkout_ref && (order.metadata as any)?.tx_ref ? (
        <CheckoutSplit txRef={String((order.metadata as any).tx_ref)} highlightOrderId={order.id} />
      ) : null}

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Change status
        </h2>

        <div className="flex flex-wrap gap-2">
          {CANONICAL_ORDER_STATUSES.map((s) => {
            const active = s === current;
            return (
              <button
                key={s}
                onClick={() => handleChange(s)}
                disabled={active || updateStatus.isPending}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#E23A2E] bg-[#E23A2E]/5 text-[#E23A2E]'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                }`}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                {ORDER_STATUS_LABELS[s]}
              </button>
            );
          })}
        </div>

        {error_ && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error_}
          </div>
        )}

        <p className="mt-4 text-xs text-neutral-500">
          Current status is <strong>{ORDER_STATUS_LABELS[current]}</strong>. Changes
          are logged and reflect in the mobile app immediately.
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Items ({order.lines.length})
        </h2>
        {order.lines.length === 0 ? (
          <p className="py-3 text-sm text-neutral-500">No line items recorded.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {order.lines.map((l, i) => (
              <li key={i} className="flex items-center justify-between py-2.5">
                <span className="text-sm text-neutral-900">
                  {l.name} <span className="text-neutral-500">× {l.qty}</span>
                </span>
                {l.price !== undefined && l.price > 0 && (
                  <span className="text-sm text-neutral-700">
                    {formatNaira(l.price * 100)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Raw metadata
        </h2>
        <pre className="overflow-x-auto rounded-lg bg-neutral-50 p-3 text-xs">
          {JSON.stringify(order.metadata, null, 2)}
        </pre>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-neutral-500">{label}</p>
      <p className="mt-1 text-neutral-900">{children}</p>
    </div>
  );
}
