'use client';

// E-Chop products (the `products` table partners manage), via /api/admin/products.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type ProductRow = {
  id: string;
  store_id: string;
  store_name: string | null;
  name: string;
  description: string | null;
  category: string | null;
  price: number; // naira
  in_stock: boolean;
  image_url: string | null;
  eta_minutes: number | null;
  created_at: string;
};

export type ProductInput = {
  store_id: string;
  name: string;
  description: string;
  category: string;
  price: number; // naira
  in_stock: boolean;
  image_url: string;
  eta_minutes: number | null;
};

export type StoreOption = { id: string; name: string; status: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
  return body as T;
}

export function useProductsList(params: {
  page: number;
  pageSize: number;
  search: string;
  availability: 'all' | 'available' | 'unavailable';
  category: string;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    availability: params.availability,
    category: params.category,
  });
  return useQuery({
    queryKey: ['products', params],
    queryFn: () =>
      api<{ rows: ProductRow[]; total: number; totals: { available: number; unavailable: number } }>(
        `/api/admin/products?${qs.toString()}`,
      ),
  });
}

export function useProductDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['product', id],
    queryFn: () => api<{ product: ProductRow }>(`/api/admin/products/${id}`),
    enabled: !!id,
  });
}

export function useProductOptions() {
  return useQuery({
    queryKey: ['product-options'],
    queryFn: () => api<{ stores: StoreOption[]; categories: string[] }>('/api/admin/products/options'),
  });
}

export function useSaveProduct(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) =>
      id
        ? api(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
        : api<{ product: ProductRow }>('/api/admin/products', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/admin/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries(),
  });
}
