'use client';

// Our Products (Hemera shop) — admin hooks.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ShopOrder, ShopOrderStatus, ShopProduct } from '@/lib/admin/shop';

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
  return body as T;
}
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export function useShopProducts() {
  return useQuery({
    queryKey: ['shop-products'],
    queryFn: () => api<{ rows: ShopProduct[] }>('/api/admin/shop/products'),
  });
}

export type ShopProductInput = {
  name?: string;
  description?: string | null;
  category?: string | null;
  price?: number;
  image_url?: string | null;
  in_stock?: boolean;
  stock_qty?: number | null;
  is_active?: boolean;
  sort_order?: number;
};

export function useSaveShopProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ShopProductInput }) =>
      id
        ? api(`/api/admin/shop/products/${id}`, json('PATCH', input))
        : api('/api/admin/shop/products', json('POST', input)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shop-products'] }),
  });
}

export function useDeleteShopProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/admin/shop/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shop-products'] }),
  });
}

export async function uploadShopImage(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const { url } = await api<{ url: string }>('/api/admin/shop/upload', { method: 'POST', body: form });
  return url;
}

export function useShopOrders(params: { status: string; search: string }) {
  const qs = new URLSearchParams(params);
  return useQuery({
    queryKey: ['shop-orders', params],
    queryFn: () => api<{ rows: ShopOrder[]; counts: Record<string, number>; paid_kobo: number }>(`/api/admin/shop/orders?${qs}`),
    refetchInterval: 30_000,
  });
}

export function useUpdateShopOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: ShopOrderStatus; note?: string }) =>
      api(`/api/admin/shop/orders/${id}`, json('PATCH', { status, note })),
    onSuccess: () => qc.invalidateQueries(),
  });
}
