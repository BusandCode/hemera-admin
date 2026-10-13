'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type PricingKey = {
  key: string;
  value: number;
};

export type PricingResponse = {
  current: PricingKey[];
  history: Array<{
    id: string;
    key: string;
    value: number;
    effective_from: string;
    changed_by: string | null;
    changed_by_name: string | null;
    note: string | null;
  }>;
};

export function usePricing() {
  return useQuery<PricingResponse>({
    queryKey: ['admin', 'pricing'],
    queryFn: async () => {
      const res = await fetch('/api/admin/pricing', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load pricing (${res.status})`);
      }
      return res.json();
    },
    staleTime: 30_000,
  });
}

export function useSavePricing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (updates: Array<{ key: string; value: number; note?: string }>) => {
      const res = await fetch('/api/admin/pricing', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ updates }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'pricing'] });
    },
  });
}

/**
 * Groups of known keys with human labels. Anything in pricing_settings that
 * isn't listed here still shows up under "Other keys" so nothing hides.
 */
export const PRICING_GROUPS: Array<{
  title: string;
  keys: Array<{ key: string; label: string; hint?: string; unit?: 'naira' | 'percent' }>;
}> = [
  {
    title: 'E-Wash — Fees',
    keys: [
      { key: 'laundry_dispatch_fee', label: 'Dispatch fee', unit: 'naira' },
      { key: 'laundry_express_fee', label: 'Express fee', unit: 'naira' },
      { key: 'laundry_service_charge', label: 'Service charge', unit: 'naira' },
    ],
  },
  {
    title: 'Referral',
    keys: [
      { key: 'referral_laundry_percent', label: 'Laundry referral discount', unit: 'percent' },
    ],
  },
];
