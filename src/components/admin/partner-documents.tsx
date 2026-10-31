'use client';

// Documents / KYC — shown on Partner Requests (and the partner page).
// Each document: View document · Verify · Reject (reason required; the partner sees it and uploads a new one).
// The partner request can be approved once every required document is verified
// (or with "Approve without documents", which shows a warning).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Clock, ExternalLink, FileText, RotateCcw, ShieldCheck, ShieldAlert, XCircle } from 'lucide-react';
import { confirmDialog } from '@/lib/confirm';

export type DocStatus = 'missing' | 'pending' | 'verified' | 'rejected';
export type PartnerDoc = {
  type: string;
  label: string;
  required: boolean;
  uploaded: boolean;
  status: DocStatus;
  reason: string | null;
  number: string | null;
  url: string | null;
  is_pdf: boolean;
  uploaded_at: string | null;
  reviewed_at: string | null;
};
export type VerificationData = {
  status: 'not_submitted' | 'pending' | 'approved' | 'rejected';
  note: string | null;
  waived: boolean;
  submitted_at: string | null;
  reviewed_at: string | null;
  is_student: boolean;
  category: 'echop' | 'ewash';
  partner_status: string;
  can_review: boolean;
  documents: PartnerDoc[];
};

export const VERIFICATION_LABEL: Record<VerificationData['status'], { label: string; cls: string }> = {
  not_submitted: { label: 'Not submitted', cls: 'bg-neutral-100 text-neutral-600 ring-neutral-200' },
  pending: { label: 'Pending review', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  rejected: { label: 'Action required', cls: 'bg-red-50 text-red-700 ring-red-200' },
  approved: { label: 'Verified', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
};

const DOC_PILL: Record<DocStatus, { label: string; cls: string }> = {
  missing: { label: 'Not uploaded', cls: 'bg-neutral-100 text-neutral-500 ring-neutral-200' },
  pending: { label: 'Pending review', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  verified: { label: 'Verified', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export function usePartnerVerification(vendorId: string) {
  return useQuery({
    queryKey: ['partner-documents', vendorId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/partners/${vendorId}/documents`, { credentials: 'same-origin', cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as VerificationData;
    },
    enabled: !!vendorId,
    refetchInterval: 30_000,
  });
}

export function PartnerDocuments({ vendorId }: { vendorId: string }) {
  const qc = useQueryClient();
  const { data, isLoading, error } = usePartnerVerification(vendorId);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function review(doc: PartnerDoc, action: 'verify' | 'reject' | 'reset') {
    if (action === 'reject' && reason.trim().length < 3) {
      toast.error('Write the reason the partner will see.');
      return;
    }
    setBusy(doc.type);
    try {
      const res = await fetch(`/api/admin/partners/${vendorId}/documents`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc_type: doc.type, action, reason: action === 'reject' ? reason.trim() : undefined }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      toast.success(
        action === 'verify' ? `${doc.label} verified` : action === 'reject' ? `${doc.label} rejected. The partner was told why.` : `${doc.label} back to pending`,
      );
      setRejecting(null);
      setReason('');
      await qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setBusy(null);
    }
  }

  const required = data?.documents.filter((d) => d.required) ?? [];
  const verifiedCount = required.filter((d) => d.status === 'verified').length;

  return (
    <div className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="h-4 w-4 text-neutral-500" />
          <p className="text-sm font-semibold text-neutral-900">Documents (KYC)</p>
          {data && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${VERIFICATION_LABEL[data.status].cls}`}>
              {data.waived ? 'Approved without documents' : VERIFICATION_LABEL[data.status].label}
            </span>
          )}
          {data?.category === 'ewash' && (
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-blue-200">
              {data.is_student ? 'Student' : 'Shop owner'}
            </span>
          )}
        </div>
        {data && !data.waived && required.length > 0 && (
          <p className="text-xs text-neutral-500">
            {verifiedCount} of {required.length} verified{data.submitted_at ? ` · sent ${when(data.submitted_at)}` : ''}
          </p>
        )}
      </div>

      {isLoading && <p className="mt-3 text-sm text-neutral-500">Loading…</p>}
      {error && <p className="mt-3 text-sm text-red-600">{(error as Error).message}</p>}

      {data?.waived && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          This partner was approved without verified documents.
        </p>
      )}
      {data && !data.waived && data.status === 'not_submitted' && (
        <p className="mt-3 rounded-lg bg-white px-3 py-2 text-sm text-neutral-600 ring-1 ring-neutral-200">
          No documents uploaded yet. The partner uploads them in Hemera Business → Profile → Verify Business.
          You can still approve without documents (you’ll see a warning first).
        </p>
      )}

      {data && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {data.documents.map((d) => {
            const pill = DOC_PILL[d.status];
            const isBusy = busy === d.type;
            return (
              <div key={d.type} className="rounded-lg border border-neutral-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-neutral-900">
                      {d.label}
                      {!d.required && <span className="ml-1 text-xs font-normal text-neutral-400">(not required)</span>}
                    </p>
                    {d.number && <p className="font-mono text-xs text-neutral-600">{d.number}</p>}
                    {d.uploaded_at && <p className="text-[11px] text-neutral-400">Uploaded {when(d.uploaded_at)}</p>}
                  </div>
                  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${pill.cls}`}>
                    {d.status === 'verified' ? <CheckCircle2 className="h-3 w-3" /> : d.status === 'rejected' ? <XCircle className="h-3 w-3" /> : d.status === 'pending' ? <Clock className="h-3 w-3" /> : null}
                    {pill.label}
                  </span>
                </div>

                {d.status === 'rejected' && d.reason && (
                  <p className="mt-2 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-700">Reason: {d.reason}</p>
                )}

                {d.uploaded && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href={d.url ?? '#'}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => { if (!d.url) { e.preventDefault(); toast.error('File not found.'); } }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View document
                    </a>
                    {data.can_review && d.status !== 'verified' && (
                      <button type="button" disabled={isBusy} onClick={() => review(d, 'verify')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                      </button>
                    )}
                    {data.can_review && d.status !== 'rejected' && (
                      <button type="button" disabled={isBusy} onClick={() => { setRejecting(d.type); setReason(''); }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    )}
                    {data.can_review && d.status === 'verified' && (
                      <button type="button" disabled={isBusy} onClick={async () => {
                          const ok = await confirmDialog({ title: `Undo verification of ${d.label}?`, description: 'It goes back to Pending review.', confirmLabel: 'Undo' });
                          if (ok) review(d, 'reset');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100 disabled:opacity-50">
                        <RotateCcw className="h-3.5 w-3.5" /> Undo
                      </button>
                    )}
                  </div>
                )}

                {rejecting === d.type && (
                  <div className="mt-3 space-y-2">
                    <textarea
                      autoFocus
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={2}
                      maxLength={300}
                      placeholder="Reason the partner will see, e.g. The bill is older than 3 months."
                      className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-400"
                    />
                    <div className="flex gap-2">
                      <button type="button" disabled={isBusy || reason.trim().length < 3} onClick={() => review(d, 'reject')}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50">
                        Reject document
                      </button>
                      <button type="button" onClick={() => { setRejecting(null); setReason(''); }}
                        className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-600">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {data && data.status === 'approved' && !data.waived && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" /> All documents verified. You can approve this partner.
        </p>
      )}
    </div>
  );
}
