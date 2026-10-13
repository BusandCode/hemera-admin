'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type PartnerRow = {
  id: string;
  name: string;
  type: 'echop' | 'ewash';
  tagline: string | null;
  cuisine: string | null;
  address: string | null;
  state: string | null;
  lga: string | null;
  image_url: string | null;
  logo_url: string | null;
  rating: number;
  eta_minutes: number;
  open_now: boolean;
  is_active: boolean;
  review_count: number;
  hours: string | null;
  menu_item_count: number;
  created_at?: string;
};

export type PartnersResponse = {
  rows: PartnerRow[];
  total: number;
  totals: {
    total: number;
    active: number;
    suspended: number;
    open_now: number;
  };
};

export type PartnerDetailResponse = {
  partner: PartnerRow;
  categories: Array<{
    id: string;
    title: string;
    item_count: number;
  }>;
  menu_items: Array<{
    id: string;
    name: string;
    price: number;
    is_available: boolean;
  }>;
};

export function usePartners(params: {
  type: 'echop' | 'ewash';
  search: string;
  status: 'all' | 'active' | 'suspended';
}) {
  const qs = new URLSearchParams({
    type: params.type,
    search: params.search,
    status: params.status,
  });

  return useQuery<PartnersResponse>({
    queryKey: ['admin', 'partners', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/partners?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load partners (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function usePartner(id: string | undefined) {
  return useQuery<PartnerDetailResponse>({
    queryKey: ['admin', 'partner', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/partners/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load partner (${res.status})`);
      }
      return res.json();
    },
  });
}

export function usePartnerActions(id: string) {
  const qc = useQueryClient();
  const toggleActive = useMutation({
    mutationFn: async (nextActive: boolean) => {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Update failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'partner', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'partners'] });
    },
  });

  const toggleOpen = useMutation({
    mutationFn: async (nextOpen: boolean) => {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ open_now: nextOpen }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Update failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'partner', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'partners'] });
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/partners/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Delete failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'partners'] });
    },
  });

  return { toggleActive, toggleOpen, remove };
}
