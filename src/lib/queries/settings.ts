'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type BankRow = {
  code: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
};

export function useBanks() {
  return useQuery<{ rows: BankRow[] }>({
    queryKey: ['admin', 'banks'],
    queryFn: async () => {
      const res = await fetch('/api/admin/settings/banks', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load banks (${res.status})`);
      }
      return res.json();
    },
    staleTime: 30_000,
  });
}

export function useSaveBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: {
      code: string;
      name: string;
      is_active: boolean;
      sort_order: number;
      isNew: boolean;
    }) => {
      const url = values.isNew
        ? '/api/admin/settings/banks'
        : `/api/admin/settings/banks/${encodeURIComponent(values.code)}`;
      const method = values.isNew ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'banks'] });
    },
  });
}

export function useDeleteBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const res = await fetch(`/api/admin/settings/banks/${encodeURIComponent(code)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Delete failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'banks'] });
    },
  });
}

export function useReferralSettings() {
  return useQuery<{
    food_discount: number;
    laundry_percent: number;
  }>({
    queryKey: ['admin', 'referral-settings'],
    queryFn: async () => {
      const res = await fetch('/api/admin/settings/referrals', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load referral settings (${res.status})`);
      }
      return res.json();
    },
    staleTime: 30_000,
  });
}

export function useSaveReferralSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: { food_discount: number; laundry_percent: number }) => {
      const res = await fetch('/api/admin/settings/referrals', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'referral-settings'] });
    },
  });
}
