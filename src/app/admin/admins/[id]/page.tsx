'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, KeyRound, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import {
  useAdminDetail,
  useUpdateAdmin,
  useAdminActions,
  ROLE_OPTIONS,
  SCOPE_OPTIONS,
  type AdminRole,
} from '@/lib/queries/admins';
import { confirmDialog } from '@/lib/confirm';
import { formatDateTime } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export default function AdminDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data, isLoading, error } = useAdminDetail(params?.id);
  const update = useUpdateAdmin(params?.id ?? '');
  const actions = useAdminActions(params?.id ?? '');

  const [role, setRole] = useState<AdminRole>('food_admin');
  const [scopes, setScopes] = useState<string[]>([]);
  const [status, setStatus] = useState<'active' | 'suspended'>('active');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (data?.admin) {
      setRole(data.admin.role);
      setScopes(data.admin.scopes);
      setStatus(data.admin.status === 'suspended' ? 'suspended' : 'active');
      setFullName(data.admin.full_name);
      setPhone(data.admin.phone ?? '');
    }
  }, [data]);

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Admin not found.'}
      </div>
    );

  const a = data.admin;

  function toggleScope(s: string) {
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  async function handleSave() {
    setActionError('');
    const ok = await confirmDialog({
      title: "Save changes to this admin?",
      description: 'Their role, access areas, status and details will be updated straight away.',
      confirmLabel: "Save changes",
    });
    if (!ok) return;
    try {
      await update.mutateAsync({ role, scopes, status, full_name: fullName, phone: phone || null });
      toast.success('Changes saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleResetPassword() {
    const ok = await confirmDialog({
      title: 'Send password reset email?',
      description: `A reset link will be sent to ${a.email}.`,
      confirmLabel: 'Send reset email',
    });
    if (!ok) return;
    setActionError('');
    try {
      await actions.resetPassword.mutateAsync();
      toast.success('Reset email sent');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleRevokeSessions() {
    const ok = await confirmDialog({
      title: 'Revoke all sessions?',
      description: `${a.full_name} will be signed out everywhere and must log in again.`,
      confirmLabel: 'Revoke sessions',
      destructive: true,
    });
    if (!ok) return;
    setActionError('');
    try {
      await actions.revokeSessions.mutateAsync();
      toast.success('Sessions revoked');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleDelete() {
    const ok = await confirmDialog({
      title: `Delete ${a.full_name}?`,
      description:
        'This removes their admin row and their auth account permanently. This cannot be undone.',
      confirmLabel: 'Delete admin',
      destructive: true,
    });
    if (!ok) return;
    setActionError('');
    try {
      await actions.remove.mutateAsync();
      toast.success('Admin deleted');
      router.push('/admin/admins');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/admins"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to admins
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900">{a.full_name}</h1>
            <p className="mt-1 text-sm text-neutral-500">{a.email}</p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-neutral-500">
              <span>Invited {formatDateTime(a.invited_at)}</span>
              {a.accepted_at && <span>Accepted {formatDateTime(a.accepted_at)}</span>}
              {a.last_login_at && <span>Last login {formatDateTime(a.last_login_at)}</span>}
            </div>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${
              a.status === 'active'
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : a.status === 'invited'
                  ? 'bg-blue-50 text-blue-700 ring-blue-200'
                  : 'bg-red-50 text-red-700 ring-red-200'
            }`}
          >
            {a.status}
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Edit
        </h2>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Phone</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <Label>Scopes</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {SCOPE_OPTIONS.map((s) => (
              <label
                key={s}
                className="flex items-center gap-2 rounded-md border border-neutral-200 px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={scopes.includes(s)}
                  onChange={() => toggleScope(s)}
                  className="h-4 w-4"
                />
                <span className="capitalize">{s}</span>
              </label>
            ))}
          </div>
        </div>

        {actionError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {actionError}
          </div>
        )}

        <div className="mt-5 flex gap-3">
          <Button
            onClick={handleSave}
            disabled={update.isPending}
            className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
          >
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Actions
        </h2>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={handleResetPassword}
            disabled={actions.resetPassword.isPending}
          >
            <KeyRound className="mr-2 h-4 w-4" />
            Send password reset
          </Button>
          <Button
            variant="outline"
            onClick={handleRevokeSessions}
            disabled={actions.revokeSessions.isPending}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Revoke sessions
          </Button>
          <Button
            variant="outline"
            onClick={handleDelete}
            disabled={actions.remove.isPending}
            className="border-red-200 text-red-700 hover:bg-red-50"
          >
            Delete admin
          </Button>
        </div>
      </div>
    </div>
  );
}
