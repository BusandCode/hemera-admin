'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  useVendorApplication,
  useVendorApplicationActions,
} from '@/lib/queries/vendor-applications';
import { confirmDialog } from '@/lib/confirm';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { PartnerDocuments, usePartnerVerification } from '@/components/admin/partner-documents';

export default function VendorApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useVendorApplication(params?.id);
  const actions = useVendorApplicationActions(params?.id ?? '');
  const { data: kyc } = usePartnerVerification(params?.id ?? '');

  const [showReject, setShowReject] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Application not found.'}
      </div>
    );

  const a = data.application;
  const canApprove = a.status === 'review' || a.status === 'rejected';
  const canReject = a.status === 'review' || a.status === 'approved';
  const deletedPartner = !!(a as { deleted_at?: string | null }).deleted_at;

  async function handleApprove() {
    const verified = kyc?.status === 'approved';
    let skipDocuments = false;
    if (verified) {
      const ok = await confirmDialog({
        title: `Approve "${a.store_name}"?`,
        description:
          a.type === 'echop'
            ? 'They can sign in to Hemera Business, set up their store and start taking E-Chop orders. They will get an email and an in-app notification.'
            : 'They can sign in to Hemera Business and start taking E-Wash orders. They will get an email and an in-app notification.',
        confirmLabel: 'Approve',
      });
      if (!ok) return;
    } else {
      const req = kyc?.documents.filter((d) => d.required) ?? [];
      const done = req.filter((d) => d.status === 'verified').length;
      const ok = await confirmDialog({
        title: 'Approve without verified documents?',
        description:
          (kyc?.status === 'not_submitted' || !kyc
            ? 'This partner has not uploaded their documents.'
            : `Only ${done} of ${req.length} documents are verified.`) +
          '\n\nWarning: you are approving a business Hemera has not verified. They will be able to receive orders straight away. This is saved in the audit log.',
        confirmLabel: 'Approve without documents',
        destructive: true,
      });
      if (!ok) return;
      skipDocuments = true;
    }
    setActionError('');
    try {
      const result = await actions.approve.mutateAsync({ skipDocuments });
      toast.success(`${a.store_name} approved. Now under ${a.type === 'echop' ? 'E-Chop' : 'E-Wash'}.`);
      void result;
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
      title: a.status === 'approved' ? 'Reject this approved partner?' : 'Reject this application?',
      description:
        a.status === 'approved'
          ? 'They stop receiving orders straight away and customers no longer see them. They get an in-app notification with your reason. You can approve them again later.'
          : 'The applicant gets an in-app notification. Your reason is saved on their account.',
      confirmLabel: 'Reject',
      destructive: true,
    });
    if (!ok) return;
    try {
      await actions.reject.mutateAsync(reason.trim());
      toast.success('Application rejected');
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
        href="/admin/partner-requests"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to requests
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-neutral-900">
                {a.store_name}
              </h1>
              <StatusPill status={a.status} />
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              {a.type === 'echop' ? 'E-Chop partner' : 'E-Wash partner'} ·
              submitted {formatDate(a.created_at)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Applicant">{a.applicant_name}</Field>
          <Field label="Email">{a.email ?? '—'}</Field>
          <Field label="Phone">{a.phone ?? '—'}</Field>
          <Field label="Address">{a.address ?? '—'}</Field>
          <Field label="State / LGA">
            {a.state && a.lga ? `${a.lga}, ${a.state}` : '—'}
          </Field>
          {a.reviewed_at && (
            <Field label="Approved">{formatDate(a.reviewed_at)}</Field>
          )}
          {a.approved_partner_id && (
            <Field label="Partner">
              <Link
                href={`/admin/partners/${a.type}/${a.approved_partner_id}`}
                className="text-[#E23A2E] hover:underline"
              >
                {a.vendor_status === 'suspended' ? 'View (suspended)' : 'View partner'}
              </Link>
            </Field>
          )}
          {a.rejection_reason && (
            <Field label="Rejection reason">{a.rejection_reason}</Field>
          )}
        </div>

        {a.store_description && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500">
              Store description
            </p>
            <p className="mt-1 text-sm text-neutral-900">{a.store_description}</p>
          </div>
        )}

        <PartnerDocuments vendorId={params?.id ?? ''} />

        {(canApprove || canReject) && !deletedPartner && (
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-5">
            {canApprove && (
            <Button
              onClick={handleApprove}
              disabled={actions.approve.isPending || actions.reject.isPending}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {actions.approve.isPending
                ? 'Approving…'
                : kyc && kyc.status !== 'approved'
                  ? 'Approve without documents'
                  : a.status === 'rejected' ? 'Approve again' : 'Approve'}
            </Button>
            )}
            {canReject && (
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
              {a.status === 'approved' ? 'Reject partner' : 'Reject'}
            </Button>
            )}
            {canApprove && kyc && kyc.status !== 'approved' && (
              <p className="text-xs text-amber-700">
                Documents not verified yet. Verify each document above, or approve without documents.
              </p>
            )}
          </div>
        )}
        {deletedPartner && (
          <p className="mt-5 text-xs text-neutral-500">This partner was deleted. Restore them from the partner page first.</p>
        )}
      </div>

      {showReject && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <h2 className="text-sm font-semibold text-red-900">{a.status === 'approved' ? 'Reject this partner' : 'Reject this application'}</h2>
          <Textarea
            className="mt-3 bg-white"
            rows={3}
            placeholder="Reason (kept on the application)"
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
    status === 'approved'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'review'
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-red-50 text-red-700 ring-red-200';
  const label = status === 'review' ? 'Under review' : status;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {label}
    </span>
  );
}
