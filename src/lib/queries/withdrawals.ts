'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type WithdrawalRow = {
  id: string;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  amount_kobo: number;
  fee_kobo: number;
  net_kobo: number;
  status: string;
  tx_ref: string | null;
  flw_transfer_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
};

export type WithdrawalsListResponse = {
  rows: WithdrawalRow[];
  total: number;
  totals: {
    pending_count: number;
    pending_kobo: number;
    approved_kobo: number;
    paid_kobo: number;
    rejected_kobo: number;
  };
};

export type WithdrawalDetailResponse = {
  withdrawal: WithdrawalRow;
};

export function useWithdrawalsList(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'pending' | 'approved' | 'paid' | 'rejected';
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
  });

  return useQuery<WithdrawalsListResponse>({
    queryKey: ['admin', 'withdrawals', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/withdrawals?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load withdrawals (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useWithdrawalDetail(id: string | undefined) {
  return useQuery<WithdrawalDetailResponse>({
    queryKey: ['admin', 'withdrawal', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/withdrawals/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load withdrawal (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useWithdrawalActions(id: string) {
  const qc = useQueryClient();

  const approve = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/withdrawals/${id}/approve`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to approve (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'withdrawal', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'withdrawals'] });
    },
  });

  const reject = useMutation({
    mutationFn: async (reason: string) => {
      const res = await fetch(`/api/admin/withdrawals/${id}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to reject (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'withdrawal', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'withdrawals'] });
    },
  });

  return { approve, reject };
}
