'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type ProductRow = {
  id: string;
  partner_id: string;
  partner_name: string | null;
  category_id: string | null;
  category_title: string | null;
  name: string;
  description: string | null;
  price: number;
  rating: number;
  eta_minutes: number | null;
  image_url: string | null;
  is_popular: boolean;
  is_available: boolean;
  todays_pick_order: number | null;
};

export type ProductsListResponse = {
  rows: ProductRow[];
  total: number;
  totals: {
    available: number;
    unavailable: number;
    popular: number;
  };
};

export type PartnerOption = {
  id: string;
  name: string;
  type: string;
};

export type CategoryOption = {
  id: string;
  title: string;
  partner_id: string;
};

export type ProductDetailResponse = {
  product: ProductRow;
};

export type ProductFormValues = {
  partner_id: string;
  category_id: string | null;
  name: string;
  description: string;
  price: number;
  rating: number;
  eta_minutes: number | null;
  image_url: string;
  is_popular: boolean;
  is_available: boolean;
  todays_pick_order: number | null;
};

export function useProductsList(params: {
  page: number;
  pageSize: number;
  search: string;
  availability: 'all' | 'available' | 'unavailable';
  popularOnly: boolean;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    availability: params.availability,
    popular: params.popularOnly ? '1' : '0',
  });

  return useQuery<ProductsListResponse>({
    queryKey: ['admin', 'products', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/products?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load products (${res.status})`);
      }
      return res.json();
    },
    staleTime: 20_000,
  });
}

export function useProductDetail(id: string | undefined) {
  return useQuery<ProductDetailResponse>({
    queryKey: ['admin', 'product', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/products/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load product (${res.status})`);
      }
      return res.json();
    },
  });
}

export function usePartnersForProducts() {
  return useQuery<{ partners: PartnerOption[] }>({
    queryKey: ['admin', 'partners-for-products'],
    queryFn: async () => {
      const res = await fetch('/api/admin/products/options', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load partners');
      return res.json();
    },
    staleTime: 5 * 60_000,
  });
}

export function useSaveProduct(id: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const url = id ? `/api/admin/products/${id}` : '/api/admin/products';
      const method = id ? 'PATCH' : 'POST';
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
      qc.invalidateQueries({ queryKey: ['admin', 'products'] });
      if (id) qc.invalidateQueries({ queryKey: ['admin', 'product', id] });
    },
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Delete failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
  });
}
