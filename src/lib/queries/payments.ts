'use client';

import { useQuery } from '@tanstack/react-query';

export type PaymentRow = {
  id: string;
  tx_ref: string | null;
  title: string | null;
  amount_kobo: number;
  status: string;
  purpose: string | null;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  created_at: string;
  paid_at: string | null;
  bank_name: string | null;
  account_number: string | null;
};

export type PaymentsListResponse = {
  rows: PaymentRow[];
  total: number;
  totals: {
    success_kobo: number;
    pending_kobo: number;
    failed_kobo: number;
  };
};

export type PaymentDetailResponse = {
  payment: PaymentRow & {
    flw_ref: string | null;
    provider_tx_id: string | null;
    idempotency_key: string | null;
    currency: string | null;
    expires_at: string | null;
    account_flw_ref: string | null;
  };
};

export function usePaymentsList(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'success' | 'pending' | 'failed';
  purpose: 'all' | 'funding' | 'echop' | 'ewash' | 'subscription' | 'eplan';
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
    purpose: params.purpose,
  });

  return useQuery<PaymentsListResponse>({
    queryKey: ['admin', 'payments', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/payments?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load payments (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function usePaymentDetail(id: string | undefined) {
  return useQuery<PaymentDetailResponse>({
    queryKey: ['admin', 'payment', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/payments/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load payment (${res.status})`);
      }
      return res.json();
    },
  });
}
