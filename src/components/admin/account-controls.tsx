'use client';

// Account controls on a user's profile: Suspend · Reactivate · Delete · Restore.
// Delete only removes access and hides the account; orders, payments and history are kept.
import { useState } from 'react';
import { toast } from 'sonner';
import { Ban, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { confirmDialog } from '@/lib/confirm';
import { useAccountAction, type AccountAction } from '@/lib/queries/users';
import { ACCOUNT_STATUS_LABEL, type AccountStatus } from '@/lib/admin/account-status';
import { formatNaira } from '@/lib/utils';

const PILL: Record<AccountStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  inactive: 'bg-red-50 text-red-700 ring-red-200',
  deleted: 'bg-neutral-100 text-neutral-600 ring-neutral-300',
};

export function AccountStatusPill({ status }: { status: AccountStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${PILL[status] ?? PILL.active}`}>
      {ACCOUNT_STATUS_LABEL[status] ?? 'Active'}
    </span>
  );
}

export function AccountControls({
  userId,
  name,
  status,
  walletKobo,
  isPartner,
}: {
  userId: string;
  name: string;
  status: AccountStatus;
  walletKobo: number;
  isPartner: boolean;
}) {
  const act = useAccountAction();
  const [asking, setAsking] = useState<null | 'suspend' | 'delete'>(null);
  const [reason, setReason] = useState('');

  async function run(action: AccountAction) {
    if ((action === 'reactivate' || action === 'restore')) {
      const ok = await confirmDialog({
        title: action === 'restore' ? `Restore ${name}?` : `Reactivate ${name}?`,
        description: isPartner
          ? 'They can sign in again. Their partner account becomes active (customers can order once they turn on Accepting orders).'
          : 'They can sign in and use Hemera again.',
        confirmLabel: action === 'restore' ? 'Restore account' : 'Reactivate',
      });
      if (!ok) return;
    }
    try {
      await act.mutateAsync({ userId, action, reason: reason.trim() || undefined });
      toast.success(
        action === 'suspend' ? `${name} suspended` : action === 'delete' ? `${name} deleted. History is kept.`
          : action === 'restore' ? `${name} restored` : `${name} reactivated`,
      );
      setAsking(null);
      setReason('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the account.');
    }
  }

  const busy = act.isPending;
  return (
    <div className="mt-5 border-t border-neutral-100 pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs uppercase tracking-wider text-neutral-500">Account</span>
        <AccountStatusPill status={status} />
        <div className="ml-auto flex flex-wrap gap-2">
          {status === 'active' && (
            <button type="button" disabled={busy} onClick={() => { setAsking('suspend'); setReason(''); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50">
              <Ban className="h-3.5 w-3.5" /> Suspend
            </button>
          )}
          {status === 'inactive' && (
            <button type="button" disabled={busy} onClick={() => run('reactivate')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
              <ShieldCheck className="h-3.5 w-3.5" /> Reactivate
            </button>
          )}
          {status !== 'deleted' && (
            <button type="button" disabled={busy} onClick={() => { setAsking('delete'); setReason(''); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          )}
          {status === 'deleted' && (
            <button type="button" disabled={busy} onClick={() => run('restore')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1C2440] disabled:opacity-50">
              <RotateCcw className="h-3.5 w-3.5" /> Restore
            </button>
          )}
        </div>
      </div>

      {asking && (
        <div className={`mt-3 rounded-lg p-3 ${asking === 'delete' ? 'bg-red-50' : 'bg-amber-50'}`}>
          <p className={`text-sm font-medium ${asking === 'delete' ? 'text-red-900' : 'text-amber-900'}`}>
            {asking === 'delete' ? `Delete ${name}?` : `Suspend ${name}?`}
          </p>
          <p className="mt-1 text-xs text-neutral-700">
            {asking === 'delete'
              ? 'They lose access and the account is hidden from the apps. Orders, payments, wallet and history are kept for accounting and disputes. You can restore it later.'
              : `They can't sign in${isPartner ? ' and stop receiving orders' : ''} until you reactivate them.`}
            {walletKobo > 0 ? ` Wallet balance ${formatNaira(walletKobo)} stays on the account.` : ''}
          </p>
          <textarea
            autoFocus
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (saved in the audit log)"
            className="mt-2 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-400"
          />
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => run(asking)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${asking === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}>
              {busy ? 'Saving…' : asking === 'delete' ? 'Delete account' : 'Suspend account'}
            </button>
            <button type="button" onClick={() => { setAsking(null); setReason(''); }}
              className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-600">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
