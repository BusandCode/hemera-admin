'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type SubscriptionRow = {
  id: string;
  ref: string | null;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  plan_id: string | null;
  plan_name: string | null;
  duration_months: number | null;
  amount_kobo: number;
  status: string;
  canonical_status: 'active' | 'suspended' | 'completed' | 'pending' | 'cancelled';
  tx_ref: string | null;
  created_at: string;
};

export type SubscriptionsListResponse = {
  rows: SubscriptionRow[];
  total: number;
  totals: {
    active: number;
    suspended?: number;
    completed: number;
    pending: number;
    cancelled: number;
  };
};

export type SubscriptionDetailResponse = {
  subscription: SubscriptionRow & {
    metadata: Record<string, unknown> | null;
  };
  plan: {
    id: string;
    plan_name: string;
    status: string;
    starts_at: string;
    ends_at: string;
    duration_months: number;
    rollover_pickups: number;
    rollover_items: number;
    rollover_large: number;
    suspended_at?: string | null;
    status_reason?: string | null;
    status_changed_at?: string | null;
  } | null;
  can_manage?: boolean;
};

export function useSubscriptionsList(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'active' | 'suspended' | 'completed' | 'pending' | 'cancelled';
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
  });

  return useQuery<SubscriptionsListResponse>({
    queryKey: ['admin', 'subscriptions', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/subscriptions?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load subscriptions (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
    refetchInterval: 30_000,
  });
}

export function useSubscriptionDetail(id: string | undefined) {
  return useQuery<SubscriptionDetailResponse>({
    queryKey: ['admin', 'subscription', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/subscriptions/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load subscription (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useSubscriptionAction(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, reason }: { action: 'suspend' | 'cancel' | 'restore'; reason?: string }) => {
      const res = await fetch(`/api/admin/subscriptions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body;
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}
