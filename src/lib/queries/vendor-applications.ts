'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type VendorApplicationRow = {
  id: string;
  type: 'echop' | 'ewash';
  applicant_name: string;
  email: string | null;
  phone: string | null;
  store_name: string;
  store_description: string | null;
  address: string | null;
  state: string | null;
  lga: string | null;
  status: 'review' | 'approved' | 'rejected';
  rejection_reason: string | null;
  approved_partner_id: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type VendorApplicationsListResponse = {
  rows: VendorApplicationRow[];
  total: number;
  totals: {
    review: number;
    approved: number;
    rejected: number;
  };
};

export function useVendorApplications(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'review' | 'approved' | 'rejected';
  type: 'all' | 'echop' | 'ewash';
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
    type: params.type,
  });

  return useQuery<VendorApplicationsListResponse>({
    queryKey: ['admin', 'vendor-applications', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/vendor-applications?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load applications (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useVendorApplication(id: string | undefined) {
  return useQuery<{ application: VendorApplicationRow }>({
    queryKey: ['admin', 'vendor-application', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/vendor-applications/${id}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load application (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useVendorApplicationActions(id: string) {
  const qc = useQueryClient();

  const approve = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/vendor-applications/${id}/approve`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Approve failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-application', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-applications'] });
    },
  });

  const reject = useMutation({
    mutationFn: async (reason: string) => {
      const res = await fetch(`/api/admin/vendor-applications/${id}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Reject failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-application', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'vendor-applications'] });
    },
  });

  return { approve, reject };
}
