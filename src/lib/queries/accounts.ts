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
