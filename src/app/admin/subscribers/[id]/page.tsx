'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Ban, PauseCircle, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { useSubscriptionAction, useSubscriptionDetail } from '@/lib/queries/subscriptions';
import {
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_STATUS_STYLES,
  monthsToLabel,
} from '@/lib/subscriptions/status';
import { formatNaira, formatDate, formatDateTime } from '@/lib/utils';

export default function SubscriptionDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useSubscriptionDetail(params?.id);
  const act = useSubscriptionAction(params?.id ?? '');
  const [asking, setAsking] = useState<null | 'suspend' | 'cancel'>(null);
  const [reason, setReason] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Subscription not found.'}
      </div>
    );

  const { subscription, plan } = data;
  const canManage = !!data.can_manage;
  const ended = plan ? new Date(plan.ends_at).getTime() <= Date.now() : true;

  async function run(action: 'suspend' | 'cancel' | 'restore') {
    if (action === 'restore') {
      const ok = await confirmDialog({
        title: 'Restore this plan?',
        description: plan?.status === 'suspended'
          ? 'The customer can request pickups again. The days it was on hold are added back to the end date.'
          : 'The customer can request pickups again until the plan’s end date.',
        confirmLabel: 'Restore plan',
      });
      if (!ok) return;
    }
    try {
      await act.mutateAsync({ action, reason: reason.trim() || undefined });
      toast.success(action === 'suspend' ? 'Plan suspended' : action === 'cancel' ? 'Plan cancelled' : 'Plan restored');
      setAsking(null);
      setReason('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the plan.');
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/subscribers"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to subscribers
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-neutral-900">
                {subscription.ref ?? subscription.id.slice(0, 8)}
              </h1>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${SUBSCRIPTION_STATUS_STYLES[subscription.canonical_status]}`}
              >
                {SUBSCRIPTION_STATUS_LABELS[subscription.canonical_status]}
              </span>
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              {subscription.plan_name ?? 'Subscription'} ·{' '}
              {monthsToLabel(subscription.duration_months)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-neutral-500">Paid</p>
            <p className="text-2xl font-semibold text-neutral-900">
              {formatNaira(subscription.amount_kobo)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Subscriber">
            {subscription.user_name ?? '—'}
            <span className="block text-xs text-neutral-500">
              {subscription.user_email ?? '—'}
            </span>
          </Field>
          <Field label="Subscribed at">
            {formatDateTime(subscription.created_at)}
          </Field>
          {subscription.tx_ref && (
            <Field label="Payment ref">
              <span className="font-mono text-xs">{subscription.tx_ref}</span>
            </Field>
          )}
        </div>
      </div>

      {plan && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">Plan</h2>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                {plan.status === 'active' && !ended && (
                  <button type="button" disabled={act.isPending} onClick={() => { setAsking('suspend'); setReason(''); }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50">
                    <PauseCircle className="h-3.5 w-3.5" /> Suspend plan
                  </button>
                )}
                {(plan.status === 'active' || plan.status === 'suspended') && (
                  <button type="button" disabled={act.isPending} onClick={() => { setAsking('cancel'); setReason(''); }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                    <Ban className="h-3.5 w-3.5" /> Cancel plan
                  </button>
                )}
                {(plan.status === 'suspended' || plan.status === 'cancelled') && (
                  <button type="button" disabled={act.isPending} onClick={() => run('restore')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
                    <PlayCircle className="h-3.5 w-3.5" /> Restore plan
                  </button>
                )}
              </div>
            )}
          </div>
          {asking && (
            <div className={`mb-4 rounded-lg p-3 ${asking === 'cancel' ? 'bg-red-50' : 'bg-amber-50'}`}>
              <p className="text-sm font-medium text-neutral-900">{asking === 'cancel' ? 'Cancel this plan?' : 'Suspend this plan?'}</p>
              <p className="mt-1 text-xs text-neutral-700">
                {asking === 'cancel'
                  ? 'The customer can no longer request pickups with it. You can restore it later while its end date hasn’t passed. The payment record is kept.'
                  : 'Pickups are paused until you restore it (e.g. while a dispute is checked). The days on hold are given back when restored.'}
                {' '}The customer is notified with your reason.
              </p>
              <textarea autoFocus rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder="Reason the customer will see"
                className="mt-2 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-400" />
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={act.isPending || reason.trim().length < 3} onClick={() => run(asking)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${asking === 'cancel' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}>
                  {act.isPending ? 'Saving…' : asking === 'cancel' ? 'Cancel plan' : 'Suspend plan'}
                </button>
                <button type="button" onClick={() => { setAsking(null); setReason(''); }}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-600">Back</button>
              </div>
            </div>
          )}
          {plan.status_reason && plan.status !== 'active' && (
            <p className="mb-3 rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-700">Reason: {plan.status_reason}</p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <Field label="Plan name">{plan.plan_name}</Field>
            <Field label="Status">
              <span className="capitalize">{plan.status === 'active' && ended ? 'ended' : plan.status}</span>
            </Field>
            <Field label="Duration">{monthsToLabel(plan.duration_months)}</Field>
            <Field label="Starts">{formatDate(plan.starts_at)}</Field>
            <Field label="Ends">{formatDate(plan.ends_at)}</Field>
            <Field label="Rollover pickups">{plan.rollover_pickups}</Field>
            <Field label="Rollover items">{plan.rollover_items}</Field>
            <Field label="Rollover large items">{plan.rollover_large}</Field>
          </div>
        </div>
      )}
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
