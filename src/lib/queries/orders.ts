'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CanonicalOrderStatus } from '@/lib/orders/status';

export type OrderRow = {
  id: string;
  ref: string | null;
  order_type: string;
  status: string;
  canonical_status: CanonicalOrderStatus;
  total_kobo: number;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  created_at: string;
  status_updated_at: string | null;
  is_subscription: boolean;
};

export type OrdersListResponse = {
  rows: OrderRow[];
  total: number;
};

export type OrderDetailResponse = {
  order: OrderRow & {
    metadata: Record<string, unknown> | null;
    lines: Array<{ name: string; qty: number; price?: number }>;
    address: string | null;
    slot: string | null;
    payment_method: string | null;
  };
};

export function useOrdersList(params: {
  page: number;
  pageSize: number;
  search: string;
  type: 'all' | 'echop' | 'ewash' | 'eplan' | 'pay_per_order';
  status: 'all' | CanonicalOrderStatus;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    type: params.type,
    status: params.status,
  });

  return useQuery<OrdersListResponse>({
    queryKey: ['admin', 'orders', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/orders?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load orders (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function useOrderDetail(id: string | undefined) {
  return useQuery<OrderDetailResponse>({
    queryKey: ['admin', 'order', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/orders/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load order (${res.status})`);
      }
      return res.json();
    },
  });
}

/**
 * Update an order's status. The API maps the canonical status back
 * to a raw DB status value that matches the mobile app per order type.
 */
export function useUpdateOrderStatus(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (status: CanonicalOrderStatus) => {
      const res = await fetch(`/api/admin/orders/${id}/status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Update failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'order', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
  });
}
