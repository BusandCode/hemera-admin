'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useEplanDetail, useCancelEplan } from '@/lib/queries/eplan';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira, formatDate, formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function EPlanDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useEplanDetail(params?.id);
  const cancel = useCancelEplan(params?.id ?? '');

  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'E-Plan not found.'}
      </div>
    );

  const { plan, deliveries } = data;
  const isActive = plan.status === 'active';

  async function handleCancel() {
    const ok = await confirmDialog({
      title: 'Cancel this E-Plan?',
      description: `Remaining balance of ${formatNaira(plan.balance_kobo)} will be refunded to the user's wallet.`,
      confirmLabel: 'Cancel plan',
      destructive: true,
    });
    if (!ok) return;
    setActionError('');
    try {
      await cancel.mutateAsync(reason.trim() || 'Cancelled by admin');
      toast.success('E-Plan cancelled, refund issued');
      setShowCancel(false);
      setReason('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cancel failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/eplan"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to E-Plans
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-neutral-900">
                {plan.plan_name}
              </h1>
              <StatusPill status={plan.status} />
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              Started {formatDate(plan.starts_at)} · Ends {formatDate(plan.ends_at)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-neutral-500">
              Remaining balance
            </p>
            <p className="text-2xl font-semibold text-neutral-900">
              {formatNaira(plan.balance_kobo)}
            </p>
            <p className="text-xs text-neutral-500">
              of {formatNaira(plan.locked_amount_kobo)} locked
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="User">
            {plan.user_name ?? '—'}
            <span className="block text-xs text-neutral-500">{plan.user_email ?? '—'}</span>
          </Field>
          <Field label="Meals range">
            {plan.meals_min}–{plan.meals_max}
          </Field>
          <Field label="Delivery window">{plan.delivery_window ?? '—'}</Field>
          <Field label="Exclusions">{plan.exclusions ?? '—'}</Field>
          <Field label="Spent so far">{formatNaira(plan.spent_kobo)}</Field>
          {plan.cancelled_at && (
            <Field label="Cancelled">{formatDateTime(plan.cancelled_at)}</Field>
          )}
        </div>

        {isActive && (
          <div className="mt-6 flex flex-wrap gap-3 border-t border-neutral-100 pt-5">
            <Button
              onClick={() => {
                setShowCancel(true);
                setActionError('');
              }}
              disabled={cancel.isPending}
              variant="outline"
              className="border-red-200 text-red-700 hover:bg-red-50"
            >
              <XCircle className="mr-2 h-4 w-4" />
              Cancel plan
            </Button>
          </div>
        )}

        {!isActive && (
          <p className="mt-5 text-xs text-neutral-500">
            This plan is <strong>{plan.status}</strong> and cannot be changed.
          </p>
        )}
      </div>

      {showCancel && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h2 className="text-sm font-semibold text-red-900">Cancel this E-Plan</h2>
          <p className="mt-1 text-xs text-red-800">
            Cancelling refunds the remaining balance of{' '}
            <strong>{formatNaira(plan.balance_kobo)}</strong> back to the user's wallet.
          </p>
          <Textarea
            className="mt-3 bg-white"
            rows={3}
            placeholder="Reason (optional, logged in audit)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-3 flex gap-3">
            <Button
              onClick={handleCancel}
              disabled={cancel.isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {cancel.isPending ? 'Cancelling…' : 'Confirm cancel'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowCancel(false);
                setReason('');
                setActionError('');
              }}
              disabled={cancel.isPending}
            >
              Keep plan
            </Button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}

      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Deliveries ({deliveries.length})
        </h2>
        {deliveries.length === 0 ? (
          <p className="py-3 text-sm text-neutral-500">No deliveries yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {deliveries.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-neutral-900">{d.title}</p>
                  {d.subtitle && (
                    <p className="text-xs text-neutral-500">{d.subtitle}</p>
                  )}
                </div>
                <div className="text-right">
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${deliveryStyle(d.status)}`}>
                    {deliveryLabel(d.status)}
                  </span>
                  {d.delivered_at && (
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatDateTime(d.delivered_at)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function deliveryLabel(s: string) {
  return s === 'delivered' ? 'Delivered' : s === 'in_transit' ? 'In transit' : 'Surprise pending';
}

function deliveryStyle(s: string) {
  return s === 'delivered'
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : s === 'in_transit'
      ? 'bg-amber-50 text-amber-700 ring-amber-200'
      : 'bg-purple-50 text-purple-700 ring-purple-200';
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-neutral-500">{label}</p>
      <p className="mt-1 text-neutral-900">{children}</p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'active'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'cancelled'
        ? 'bg-red-50 text-red-700 ring-red-200'
        : 'bg-blue-50 text-blue-700 ring-blue-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {status}
    </span>
  );
}
