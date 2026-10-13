'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type CampaignRow = {
  id: string;
  title: string;
  body: string;
  category: string;
  audience: { scope: string; state?: string; lga?: string };
  status: 'draft' | 'sending' | 'sent' | 'failed' | 'cancelled';
  recipient_count: number;
  push_sent: boolean;
  created_at: string;
  sent_at: string | null;
  created_by_name: string | null;
};

export type CampaignsResponse = {
  rows: CampaignRow[];
  total: number;
};

export type PromoRow = {
  code: string;
  percent: number;
  label: string;
  is_active: boolean;
  max_uses: number | null;
  used_count: number;
  expires_at: string | null;
  created_at: string;
};

export type PromosResponse = {
  rows: PromoRow[];
  total: number;
};

export function useCampaigns() {
  return useQuery<CampaignsResponse>({
    queryKey: ['admin', 'campaigns'],
    queryFn: async () => {
      const res = await fetch('/api/admin/campaigns', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load campaigns (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useCampaign(id: string | undefined) {
  return useQuery<{ campaign: CampaignRow }>({
    queryKey: ['admin', 'campaign', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/campaigns/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load campaign (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useSendCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: {
      title: string;
      body: string;
      category: string;
      audience: { scope: string; state?: string; lga?: string };
      push: boolean;
    }) => {
      const res = await fetch('/api/admin/campaigns', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Send failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'campaigns'] });
    },
  });
}

export function usePromos() {
  return useQuery<PromosResponse>({
    queryKey: ['admin', 'promos'],
    queryFn: async () => {
      const res = await fetch('/api/admin/promos', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load promos (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useSavePromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: {
      code: string;
      percent: number;
      label: string;
      is_active: boolean;
      max_uses: number | null;
      expires_at: string | null;
      isNew: boolean;
    }) => {
      const url = values.isNew
        ? '/api/admin/promos'
        : `/api/admin/promos/${encodeURIComponent(values.code)}`;
      const method = values.isNew ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Save failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'promos'] });
    },
  });
}

export function useDeletePromo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const res = await fetch(`/api/admin/promos/${encodeURIComponent(code)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Delete failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'promos'] });
    },
  });
}
