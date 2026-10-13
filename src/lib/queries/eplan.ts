'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type EplanRow = {
  id: string;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  plan_name: string;
  locked_amount_kobo: number;
  balance_kobo: number;
  spent_kobo: number;
  status: string;
  starts_at: string;
  ends_at: string;
  cancelled_at: string | null;
  meals_min: number | null;
  meals_max: number | null;
  delivery_window: string | null;
  exclusions: string | null;
  created_at: string;
};

export type EplansListResponse = {
  rows: EplanRow[];
  total: number;
  totals: {
    active_count: number;
    active_locked_kobo: number;
    active_balance_kobo: number;
  };
};

export type EplanWalletResponse = {
  rows: EplanRow[];
  total: number;
  totals: {
    funded_users: number;
    total_locked_kobo: number;
    total_balance_kobo: number;
  };
};

export type EplanDetailResponse = {
  plan: EplanRow;
  deliveries: Array<{
    id: string;
    title: string;
    subtitle: string | null;
    status: 'delivered' | 'in_transit' | 'surprise_pending';
    delivered_at: string | null;
    created_at: string;
  }>;
};

export function useEplansList(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'active' | 'cancelled' | 'completed';
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
  });

  return useQuery<EplansListResponse>({
    queryKey: ['admin', 'eplan', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/eplan?${qs.toString()}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load E-Plans (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function useEplanWallet() {
  return useQuery<EplanWalletResponse>({
    queryKey: ['admin', 'eplan', 'wallet'],
    queryFn: async () => {
      const res = await fetch('/api/admin/eplan/wallet', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load wallet (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function useEplanDetail(id: string | undefined) {
  return useQuery<EplanDetailResponse>({
    queryKey: ['admin', 'eplan', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/eplan/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load E-Plan (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useCancelEplan(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (reason: string) => {
      const res = await fetch(`/api/admin/eplan/${id}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Cancel failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'eplan'] });
    },
  });
}
