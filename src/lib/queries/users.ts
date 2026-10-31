'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccountStatus } from '@/lib/admin/account-status';

export type UserRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  gender: string | null;
  photo_url: string | null;
  state: string | null;
  lga: string | null;
  wallet_balance_kobo: number;
  status: AccountStatus;
  deleted_at?: string | null;
  status_changed_at?: string | null;
  is_admin_login?: boolean;
  created_at: string;
};

export type UsersListResponse = {
  rows: UserRow[];
  total: number;
};

export type UserDetailResponse = {
  user: UserRow;
  addresses: Array<{
    id: string;
    label: string;
    full_address: string;
    details: string | null;
    state: string | null;
    lga: string | null;
    is_default: boolean;
  }>;
  recent_orders: Array<{
    id: string;
    order_type: string;
    status: string;
    total_kobo: number;
    ref: string | null;
    created_at: string;
  }>;
  recent_payments: Array<{
    id: string;
    tx_ref: string | null;
    title: string | null;
    amount_kobo: number;
    status: string;
    purpose: string | null;
    created_at: string;
  }>;
};

export function useUsersList(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'active' | 'suspended';
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
  });

  return useQuery<UsersListResponse>({
    queryKey: ['admin', 'users', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load users (${res.status})`);
      }
      return res.json();
    },
    staleTime: 30_000,
  });
}

export function useUserDetail(id: string | undefined) {
  return useQuery<UserDetailResponse>({
    queryKey: ['admin', 'user', id],
    enabled: !!id,
    refetchInterval: 30_000,
    queryFn: async () => {
      const res = await fetch(`/api/admin/users/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load user (${res.status})`);
      }
      return res.json();
    },
  });
}

export type AccountAction = 'suspend' | 'reactivate' | 'delete' | 'restore';

/** Suspend / reactivate / delete / restore an account. Every list and page refreshes straight away. */
export function useAccountAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, action, reason }: { userId: string; action: AccountAction; reason?: string }) => {
      const res = await fetch(`/api/admin/users/${userId}/status`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as { ok: true };
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}
