'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useSubscriptionDetail } from '@/lib/queries/subscriptions';
import {
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_STATUS_STYLES,
  monthsToLabel,
} from '@/lib/subscriptions/status';
import { formatNaira, formatDate, formatDateTime } from '@/lib/utils';

export default function SubscriptionDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useSubscriptionDetail(params?.id);

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Subscription not found.'}
      </div>
    );

  const { subscription, plan } = data;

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
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
            Active plan
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <Field label="Plan name">{plan.plan_name}</Field>
            <Field label="Status">
              <span className="capitalize">{plan.status}</span>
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

      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Raw metadata
        </h2>
        <pre className="overflow-x-auto rounded-lg bg-neutral-50 p-3 text-xs">
          {JSON.stringify(subscription.metadata, null, 2)}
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
