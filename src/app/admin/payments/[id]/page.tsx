'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { usePaymentDetail } from '@/lib/queries/payments';
import { formatNaira, formatDateTime } from '@/lib/utils';
import { CheckoutSplit } from '@/components/admin/checkout-split';

export default function PaymentDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = usePaymentDetail(params?.id);

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Payment not found.'}
      </div>
    );

  const { payment } = data;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/payments"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to payments
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-mono text-lg font-semibold text-neutral-900">
              {payment.tx_ref ?? payment.id.slice(0, 12)}
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              {payment.title ?? '—'} · {formatDateTime(payment.created_at)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-neutral-500">Amount</p>
            <p className="text-2xl font-semibold text-neutral-900">
              {formatNaira(payment.amount_kobo)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Status">
            <span className="capitalize">{payment.status}</span>
          </Field>
          <Field label="Purpose">
            <span className="capitalize">{payment.purpose ?? '—'}</span>
          </Field>
          <Field label="Customer">
            {payment.user_name ?? '—'}
            <span className="block text-xs text-neutral-500">
              {payment.user_email ?? '—'}
            </span>
          </Field>
          {payment.bank_name && <Field label="Bank">{payment.bank_name}</Field>}
          {payment.account_number && (
            <Field label="Account number">
              <span className="font-mono">{payment.account_number}</span>
            </Field>
          )}
          {payment.flw_ref && (
            <Field label="Flutterwave ref">
              <span className="font-mono text-xs">{payment.flw_ref}</span>
            </Field>
          )}
          {payment.provider_tx_id && (
            <Field label="Provider tx id">
              <span className="font-mono text-xs">{payment.provider_tx_id}</span>
            </Field>
          )}
          {payment.currency && <Field label="Currency">{payment.currency}</Field>}
          {payment.paid_at && (
            <Field label="Paid at">{formatDateTime(payment.paid_at)}</Field>
          )}
          {payment.expires_at && (
            <Field label="Expires at">{formatDateTime(payment.expires_at)}</Field>
          )}
          {payment.idempotency_key && (
            <Field label="Idempotency key">
              <span className="font-mono text-xs">{payment.idempotency_key}</span>
            </Field>
          )}
        </div>
      </div>

      {payment.tx_ref && <CheckoutSplit txRef={payment.tx_ref} />}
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
