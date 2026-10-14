#!/usr/bin/env bash
# Adds the Suspended Accounts page to hemera-admin.
# Run from the project root:   bash create-suspended-accounts.sh
# (Windows: run it in Git Bash or WSL.)
set -euo pipefail

if [ ! -f package.json ]; then
  echo "✗ Run this from the hemera-admin project root (where package.json is)."
  exit 1
fi

# Find where your existing files live, so this works with or without a src/ folder
ORDERS_PAGE=$(find . -path ./node_modules -prune -o -path ./.next -prune -o \
  -path '*admin/orders/page.tsx' -print | head -n 1)
ORDERS_QUERIES=$(find . -path ./node_modules -prune -o -path ./.next -prune -o \
  -path '*lib/queries/orders.ts' -print | head -n 1)

if [ -z "$ORDERS_PAGE" ] || [ -z "$ORDERS_QUERIES" ]; then
  echo "✗ Couldn't find admin/orders/page.tsx or lib/queries/orders.ts."
  exit 1
fi

PAGE_DIR="$(dirname "$(dirname "$ORDERS_PAGE")")/suspended-accounts"
QUERIES_DIR="$(dirname "$ORDERS_QUERIES")"
PAGE_FILE="$PAGE_DIR/page.tsx"
QUERIES_FILE="$QUERIES_DIR/accounts.ts"

for f in "$PAGE_FILE" "$QUERIES_FILE"; do
  if [ -e "$f" ]; then
    echo "✗ $f already exists. Move it aside and run again."
    exit 1
  fi
done

mkdir -p "$PAGE_DIR"

cat > "$QUERIES_FILE" <<'HEMERA_ACCOUNTS_TS'
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

// Untyped on purpose: the new RPCs aren't in lib/supabase/types.ts yet.
// After you regenerate the types, you can drop this cast.
const supabase = createClient() as unknown as SupabaseClient;

export type RestrictedAccount = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  kind: 'user_deleted' | 'suspended';
  deleted_at: string | null;
  deletion_reason: string | null;
  banned_until: string | null;
  wallet_balance_kobo: number;
};

export type LifecycleAction = 'reactivate' | 'purge';

const RESTRICTED_KEY = ['restricted-accounts'] as const;

export function useRestrictedAccounts() {
  return useQuery({
    queryKey: RESTRICTED_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_list_restricted_accounts');
      if (error) {
        throw new Error(
          error.code === '42501'
            ? "You don't have permission to view these accounts."
            : error.message,
        );
      }
      return (data ?? []) as RestrictedAccount[];
    },
  });
}

export function useAdminRole() {
  return useQuery({
    queryKey: ['current-admin-role'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('current_admin_role');
      if (error) throw new Error(error.message);
      return (data ?? null) as string | null;
    },
    staleTime: 5 * 60 * 1000,
  });
}

const ERROR_MESSAGES: Record<string, string> = {
  FORBIDDEN: "You don't have permission to do this.",
  UNAUTHENTICATED: 'Your session has expired. Sign in again.',
  ACCOUNT_NOT_FOUND: 'This account no longer exists.',
  NOT_A_DELETED_ACCOUNT: 'Only accounts deleted by the user can be reactivated here.',
  ONLY_DELETED_ACCOUNTS_CAN_BE_PURGED: 'Only accounts deleted by the user can be permanently deleted.',
  WALLET_BALANCE_REMAINING: 'Refund the remaining wallet balance before permanently deleting this account.',
  CANNOT_TARGET_SELF: "You can't change your own account here.",
};

async function callLifecycle(action: LifecycleAction, userId: string, note?: string) {
  const { data, error } = await supabase.functions.invoke('admin-account-lifecycle', {
    body: { action, userId, note },
  });
  if (!error) return data as { status: string; emailRetentionDays?: number | null };

  let payload: { code?: string; message?: string } | null = null;
  if (error instanceof FunctionsHttpError) {
    try {
      payload = await error.context.json();
    } catch {
      payload = null;
    }
  }

  if (payload?.code && ERROR_MESSAGES[payload.code]) throw new Error(ERROR_MESSAGES[payload.code]);
  if (payload?.message?.includes('Database error deleting user')) {
    throw new Error(
      'Linked records are blocking permanent deletion. Check the foreign keys on auth.users.',
    );
  }
  throw new Error('Something went wrong. Please try again.');
}

export function useAccountLifecycle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ action, userId, note }: { action: LifecycleAction; userId: string; note?: string }) =>
      callLifecycle(action, userId, note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RESTRICTED_KEY }),
  });
}
HEMERA_ACCOUNTS_TS

cat > "$PAGE_FILE" <<'HEMERA_PAGE_TSX'
'use client';

import { useMemo, useState } from 'react';
import { Search, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira, formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  useAccountLifecycle,
  useAdminRole,
  useRestrictedAccounts,
  type RestrictedAccount,
} from '@/lib/queries/accounts';

const KIND_TABS = [
  { key: 'all', label: 'All' },
  { key: 'user_deleted', label: 'Deleted by user' },
  { key: 'suspended', label: 'Suspended' },
] as const;

type KindKey = (typeof KIND_TABS)[number]['key'];

const KIND_LABELS: Record<RestrictedAccount['kind'], string> = {
  user_deleted: 'Deleted by user',
  suspended: 'Suspended',
};

const KIND_STYLES: Record<RestrictedAccount['kind'], string> = {
  user_deleted: 'bg-amber-50 text-amber-700 ring-amber-200',
  suspended: 'bg-red-50 text-red-700 ring-red-200',
};

const displayName = (a: RestrictedAccount) =>
  a.full_name?.trim() || a.email || a.user_id.slice(0, 8);

export default function SuspendedAccountsPage() {
  const [kind, setKind] = useState<KindKey>('all');
  const [search, setSearch] = useState('');

  const { data, isLoading, error } = useRestrictedAccounts();
  const { data: role } = useAdminRole();
  const lifecycle = useAccountLifecycle();

  const isSuperadmin = role === 'superadmin';
  const busyUserId = lifecycle.isPending ? lifecycle.variables?.userId : undefined;

  const counts = useMemo(() => {
    const list = data ?? [];
    return {
      all: list.length,
      user_deleted: list.filter((a) => a.kind === 'user_deleted').length,
      suspended: list.filter((a) => a.kind === 'suspended').length,
    };
  }, [data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter(
      (a) =>
        (kind === 'all' || a.kind === kind) &&
        (!q || [a.full_name, a.email, a.phone].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [data, kind, search]);

  async function handleReactivate(a: RestrictedAccount) {
    const ok = await confirmDialog({
      title: `Reactivate ${displayName(a)}?`,
      description:
        'They will be able to sign in again with their existing password, and their email will no longer be reserved.',
      confirmLabel: 'Reactivate account',
    });
    if (!ok) return;
    try {
      await lifecycle.mutateAsync({ action: 'reactivate', userId: a.user_id });
      toast.success(`${displayName(a)} has been reactivated`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reactivation failed.');
    }
  }

  async function handlePurge(a: RestrictedAccount) {
    if (a.wallet_balance_kobo > 0) {
      toast.error(
        `Refund the ${formatNaira(a.wallet_balance_kobo)} wallet balance before permanently deleting this account.`,
      );
      return;
    }
    const ok = await confirmDialog({
      title: `Permanently delete ${displayName(a)}?`,
      description:
        'This removes the account and its sign-in for good. It cannot be reactivated afterwards.',
      confirmLabel: 'Permanently delete',
    });
    if (!ok) return;
    try {
      const result = await lifecycle.mutateAsync({ action: 'purge', userId: a.user_id });
      const days = result?.emailRetentionDays;
      const emailNote =
        days === 0
          ? 'The email can be used again.'
          : days
            ? `The email stays reserved for ${days} days.`
            : 'The email stays reserved.';
      toast.success(`${displayName(a)} was permanently deleted. ${emailNote}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Permanent deletion failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Suspended Accounts</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {counts.all} {counts.all === 1 ? 'account' : 'accounts'} without app access
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {KIND_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setKind(t.key)}
            className={
              kind === t.key
                ? 'whitespace-nowrap rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
            }
          >
            {t.label} ({counts[t.key]})
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Search by name, email or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Account</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3 text-right">Wallet</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  {search || kind !== 'all'
                    ? 'No accounts match your filters.'
                    : 'No suspended or deleted accounts.'}
                </td>
              </tr>
            )}
            {rows.map((a) => {
              const busy = busyUserId === a.user_id;
              return (
                <tr
                  key={a.user_id}
                  className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-neutral-900">{displayName(a)}</div>
                    <div className="text-xs text-neutral-500">
                      {[a.email, a.phone].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${KIND_STYLES[a.kind]}`}
                    >
                      {KIND_LABELS[a.kind]}
                    </span>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-neutral-700">
                    <span className="line-clamp-2" title={a.deletion_reason ?? undefined}>
                      {a.deletion_reason ?? '—'}
                    </span>
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right font-medium ${
                      a.wallet_balance_kobo > 0 ? 'text-amber-700' : 'text-neutral-900'
                    }`}
                  >
                    {formatNaira(a.wallet_balance_kobo)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-500">
                    {a.kind === 'user_deleted'
                      ? a.deleted_at
                        ? formatDate(a.deleted_at)
                        : '—'
                      : a.banned_until
                        ? `Until ${formatDate(a.banned_until)}`
                        : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {a.kind === 'user_deleted' ? (
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={lifecycle.isPending}
                          onClick={() => handleReactivate(a)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {busy && lifecycle.variables?.action === 'reactivate'
                            ? 'Reactivating…'
                            : 'Reactivate'}
                        </Button>
                        {isSuperadmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={lifecycle.isPending}
                            onClick={() => handlePurge(a)}
                            className="border-red-200 text-[#E23A2E] hover:bg-red-50 hover:text-[#E23A2E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {busy && lifecycle.variables?.action === 'purge'
                              ? 'Deleting…'
                              : 'Delete permanently'}
                          </Button>
                        )}
                      </div>
                    ) : (
                      <p className="text-right text-xs text-neutral-400">No actions here</p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
HEMERA_PAGE_TSX

echo "✓ Created $QUERIES_FILE"
echo "✓ Created $PAGE_FILE"
echo
echo "Next: add the sidebar link. Your nav is probably in one of these files:"
grep -rl "/admin/orders" --include='*.tsx' --include='*.ts' . \
  --exclude-dir=node_modules --exclude-dir=.next 2>/dev/null \
  | grep -v "admin/orders/" | grep -v "lib/queries" || true
