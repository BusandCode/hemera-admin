'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type WashPlanRow = {
  plan_id: string;
  name: string;
  price_naira: number;
  tagline: string | null;
  features: string[];
  image_url: string | null;
  accent: string | null;
  recommended: boolean;
  monthly_pickups: number;
  monthly_items: number;
  max_large_items: number;
};

export type WashPlansResponse = {
  plans: WashPlanRow[];
  durations: Array<{ months: number; save_pct: number }>;
};

export function useWashPlans() {
  return useQuery<WashPlansResponse>({
    queryKey: ['admin', 'wash-plans'],
    queryFn: async () => {
      const res = await fetch('/api/admin/wash-plans', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load plans (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function useSaveWashPlans() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      plans: WashPlanRow[];
      durations: Array<{ months: number; save_pct: number }>;
    }) => {
      const res = await fetch('/api/admin/wash-plans', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'wash-plans'] });
    },
  });
}
