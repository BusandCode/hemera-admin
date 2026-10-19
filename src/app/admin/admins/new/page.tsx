'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Copy, RefreshCw, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import {
  useInviteAdmin,
  ROLE_OPTIONS,
  SCOPE_OPTIONS,
  type AdminRole,
} from '@/lib/queries/admins';
import { generatePassword } from '@/lib/password';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export default function InviteAdminPage() {
  const router = useRouter();
  const invite = useInviteAdmin();

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AdminRole>('food_admin');
  const [scopes, setScopes] = useState<string[]>(['admin']);
  const [error, setError] = useState('');

  const [useInitialPassword, setUseInitialPassword] = useState(false);
  const [password, setPassword] = useState('');

  const [createdWithPassword, setCreatedWithPassword] = useState<{
    email: string;
    password: string;
    name: string;
  } | null>(null);

  function toggleScope(s: string) {
    setScopes((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    );
  }

  function regenerate() {
    setPassword(generatePassword(16));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim()) return setError('Email is required.');
    if (!fullName.trim()) return setError('Full name is required.');
    if (useInitialPassword && password.length < 8) {
      return setError('Password must be at least 8 characters.');
    }

    const ok = await confirmDialog({
      title: "Invite this admin?",
      description: `${fullName.trim()} (${email.trim().toLowerCase()}) will get access to the admin dashboard with the role and areas you chose.`,
      confirmLabel: "Invite admin",
    });
    if (!ok) return;

    try {
      await invite.mutateAsync({
        email: email.trim().toLowerCase(),
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        role,
        scopes,
        initialPassword: useInitialPassword ? password : undefined,
      });

      if (useInitialPassword) {
        setCreatedWithPassword({
          email: email.trim().toLowerCase(),
          password,
          name: fullName.trim(),
        });
      } else {
        toast.success(`Invite sent to ${email}`);
        router.push('/admin/admins');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed.';
      setError(msg);
      toast.error(msg);
    }
  }

  if (createdWithPassword) {
    return (
      <div className="space-y-6">
        <Link
          href="/admin/admins"
          className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to admins
        </Link>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <h1 className="text-lg font-semibold text-emerald-900">
                Admin created
              </h1>
              <p className="mt-1 text-sm text-emerald-800">
                Send these credentials to <strong>{createdWithPassword.name}</strong>{' '}
                via WhatsApp or SMS — <strong>never by email</strong>. The password
                is shown only once.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3 rounded-lg bg-white p-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-neutral-500">
                Email
              </p>
              <p className="mt-0.5 font-mono text-sm text-neutral-900">
                {createdWithPassword.email}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-neutral-500">
                Password
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <code className="flex-1 rounded bg-neutral-100 px-3 py-1.5 font-mono text-sm text-neutral-900">
                  {createdWithPassword.password}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(createdWithPassword.password);
                    toast.success('Password copied');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <strong>Important:</strong> Tell them to change this password on their
            first login (Profile → Change Password). Never send passwords by email.
          </div>

          <div className="mt-5 flex gap-3">
            <Button
              onClick={() => router.push('/admin/admins')}
              className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
            >
              Done
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setCreatedWithPassword(null);
                setEmail('');
                setFullName('');
                setPhone('');
                setPassword('');
                setUseInitialPassword(false);
              }}
            >
              Add another
            </Button>
          </div>
        </div>
      </div>
    );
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

      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Add admin</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Invite by email, or set an initial password to hand over directly.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6"
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Email</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Full name</Label>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Phone (optional)</Label>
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
        </div>

        <div className="space-y-2">
          <Label>Scopes (module access)</Label>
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

        <div className="rounded-lg border border-neutral-200 p-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={useInitialPassword}
              onChange={(e) => {
                setUseInitialPassword(e.target.checked);
                if (e.target.checked && !password) {
                  setPassword(generatePassword(16));
                }
              }}
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1">
              <div className="text-sm font-medium text-neutral-900">
                Set an initial password instead of emailing an invite
              </div>
              <div className="mt-1 text-xs text-neutral-500">
                Use this if email delivery isn't working. You'll see the password
                once — hand it to the new admin via WhatsApp or SMS. Never send it
                by email.
              </div>
            </div>
          </label>

          {useInitialPassword && (
            <div className="mt-4 space-y-2">
              <Label>Initial password</Label>
              <div className="flex items-center gap-2">
                <Input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={regenerate}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(password);
                    toast.success('Copied');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="text-xs text-neutral-500">
                They'll be marked active immediately and can log in right away.
              </p>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <Button
            type="submit"
            disabled={invite.isPending}
            className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
          >
            {invite.isPending
              ? 'Creating…'
              : useInitialPassword
                ? 'Create admin'
                : 'Send invite'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push('/admin/admins')}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
