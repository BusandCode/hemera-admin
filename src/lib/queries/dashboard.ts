'use client';

import { useQuery } from '@tanstack/react-query';

export type DashboardResponse = {
  stats: {
    users: number;
    orders_today: number;
    revenue_30d_kobo: number;
    pending_withdrawals: number;
    ewash_partners: number;
    echop_partners: number;
    eplan_active: number;
  };
  recent_orders: Array<{
    id: string;
    ref: string | null;
    order_type: string;
    status: string;
    total_kobo: number;
    created_at: string;
  }>;
};

export function useDashboard() {
  return useQuery<DashboardResponse>({
    queryKey: ['admin', 'dashboard'],
    queryFn: async () => {
      const res = await fetch('/api/admin/dashboard', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load dashboard (${res.status})`);
      }
      return res.json();
    },
    staleTime: 30_000,
  });
}
