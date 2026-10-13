'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next') ?? '/admin/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');

    try {
      const supabase = createClient();

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError || !data.user) {
        setError(signInError?.message ?? 'Could not sign in.');
        return;
      }

      const { data: adminRow, error: adminError } = await supabase
        .from('admins')
        .select('id, status')
        .eq('user_id', data.user.id)
        .maybeSingle();

      if (adminError) {
        await supabase.auth.signOut();
        setError(`Database error: ${adminError.message}`);
        return;
      }

      if (!adminRow) {
        await supabase.auth.signOut();
        setError('That account is not an admin.');
        return;
      }

      if (adminRow.status !== 'active') {
        await supabase.auth.signOut();
        setError(
          `Your admin account is ${adminRow.status}. Contact the superadmin.`,
        );
        return;
      }

      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B1020] p-6">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <div className="mb-5 inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E23A2E]" />
            <span className="text-sm font-bold tracking-[0.25em] text-white">
              HEMERA
            </span>
          </div>
          <h1 className="text-3xl font-semibold text-white">Admin sign in</h1>
          <p className="mt-3 text-sm text-[#8A90A2]">
            Authorized personnel only. All actions are logged.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-7 rounded-2xl bg-white px-8 py-10 shadow-xl"
        >
          <div className="space-y-3">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              className="h-12"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@hemera.ng"
              required
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-[#E23A2E] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              className="h-12"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <Button
            type="submit"
            className="h-12 w-full bg-[#E23A2E] text-base text-white hover:bg-[#C92E23]"
            disabled={busy}
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>

          <p className="pt-3 text-center text-xs text-neutral-500">
            Access is invite-only. Contact the superadmin for access.
          </p>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}