'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useWithdrawalDetail, useWithdrawalActions } from '@/lib/queries/withdrawals';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira, formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function WithdrawalDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useWithdrawalDetail(params?.id);
  const actions = useWithdrawalActions(params?.id ?? '');

  const [showReject, setShowReject] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Withdrawal not found.'}
      </div>
    );

  const w = data.withdrawal;
  const isPending = w.status === 'pending';

  async function handleApprove() {
    const ok = await confirmDialog({
      title: 'Mark this withdrawal as paid?',
      description: `Only approve after you have sent ${formatNaira(w.amount_kobo)} to ${w.account_name ?? w.user_name ?? 'the customer'}${w.bank_name ? ` (${w.bank_name}${w.account_number ? ` · ${w.account_number}` : ''})` : ''}.\nThe request will be marked as paid and the customer notified.`,
      confirmLabel: 'Yes, I sent it',
    });
    if (!ok) return;
    setActionError('');
    try {
      await actions.approve.mutateAsync();
      toast.success('Withdrawal marked as paid');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Approve failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleReject() {
    setActionError('');
    if (reason.trim().length < 3) {
      setActionError('Please provide a reason (at least 3 characters).');
      return;
    }
    const ok = await confirmDialog({
      title: 'Reject this withdrawal?',
      description: 'The money goes back into the customer\'s Hemera wallet and they will see your reason. This cannot be undone.',
      confirmLabel: 'Reject',
      destructive: true,
    });
    if (!ok) return;
    try {
      await actions.reject.mutateAsync(reason.trim());
      toast.success('Withdrawal rejected');
      setShowReject(false);
      setReason('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reject failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/withdrawals"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to withdrawals
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-mono text-lg font-semibold text-neutral-900">
              {w.tx_ref ?? w.id.slice(0, 10)}
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              Requested {formatDateTime(w.created_at)}
            </p>
            <div className="mt-3">
              <StatusPill status={w.status} />
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-neutral-500">
              Amount
            </p>
            <p className="text-2xl font-semibold text-neutral-900">
              {formatNaira(w.amount_kobo)}
            </p>
            {w.fee_kobo > 0 && (
              <p className="text-xs text-neutral-500">
                Net after fee: {formatNaira(w.net_kobo)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="User">
            {w.user_name ?? '—'}
            <span className="block text-xs text-neutral-500">{w.user_email ?? '—'}</span>
          </Field>
          <Field label="Bank">{w.bank_name ?? '—'}</Field>
          <Field label="Account name">{w.account_name ?? '—'}</Field>
          <Field label="Account number">
            <span className="font-mono">{w.account_number ?? '—'}</span>
          </Field>
          {w.flw_transfer_id && (
            <Field label="Flutterwave transfer">
              <span className="font-mono text-xs">{w.flw_transfer_id}</span>
            </Field>
          )}
          {w.reviewed_at && (
            <Field label="Reviewed at">{formatDateTime(w.reviewed_at)}</Field>
          )}
          {w.rejection_reason && (
            <Field label="Rejection reason">{w.rejection_reason}</Field>
          )}
        </div>

        {isPending && (
          <div className="mt-6 flex flex-wrap gap-3 border-t border-neutral-100 pt-5">
            <Button
              onClick={handleApprove}
              disabled={actions.approve.isPending || actions.reject.isPending}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {actions.approve.isPending ? 'Saving…' : 'Approve (money sent)'}
            </Button>
            <Button
              onClick={() => {
                setShowReject(true);
                setActionError('');
              }}
              disabled={actions.approve.isPending || actions.reject.isPending}
              variant="outline"
              className="border-red-200 text-red-700 hover:bg-red-50"
            >
              <XCircle className="mr-2 h-4 w-4" />
              Reject
            </Button>
          </div>
        )}

        {!isPending && (
          <p className="mt-5 text-xs text-neutral-500">
            This request is <strong>{w.status}</strong> and cannot be changed.
          </p>
        )}
      </div>

      {showReject && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h2 className="text-sm font-semibold text-red-900">Reject this withdrawal</h2>
          <p className="mt-1 text-xs text-red-800">
            The user will see this reason. Be specific.
          </p>
          <Textarea
            className="mt-3 bg-white"
            rows={3}
            placeholder="e.g. Account details do not match the account holder name."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-3 flex gap-3">
            <Button
              onClick={handleReject}
              disabled={actions.reject.isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {actions.reject.isPending ? 'Rejecting…' : 'Confirm rejection'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowReject(false);
                setReason('');
                setActionError('');
              }}
              disabled={actions.reject.isPending}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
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

function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'paid' || status === 'approved'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'pending'
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-red-50 text-red-700 ring-red-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {status}
    </span>
  );
}
