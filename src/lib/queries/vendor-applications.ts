'use client';

// Partner requests, read from the `vendors` table via /api/admin/vendor-applications.
// (File name kept so existing imports keep working.)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type PartnerRequestStatus = 'review' | 'approved' | 'rejected';

export type VendorApplication = {
  id: string;
  type: 'echop' | 'ewash';
  store_name: string;
  applicant_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  state: string | null;
  lga: string | null;
  store_description: string | null;
  status: PartnerRequestStatus;
  vendor_status: 'pending' | 'active' | 'suspended' | 'rejected';
  reviewed_at: string | null;
  approved_partner_id: string | null;
  rejection_reason: string | null;
  created_at: string;
};

type ListParams = {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | PartnerRequestStatus;
  type: 'all' | 'echop' | 'ewash';
};

type ListResponse = {
  rows: VendorApplication[];
  total: number;
  totals: { review: number; approved: number; rejected: number };
};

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

const BASE = '/api/admin/vendor-applications';

export function useVendorApplications(params: ListParams) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
    type: params.type,
  });
  return useQuery({
    queryKey: ['partner-requests', params],
    queryFn: () => api<ListResponse>(`${BASE}?${qs.toString()}`),
  });
}

export function useVendorApplication(id: string | undefined) {
  return useQuery({
    queryKey: ['partner-request', id],
    queryFn: () => api<{ application: VendorApplication }>(`${BASE}/${id}`),
    enabled: !!id,
  });
}

export function useVendorApplicationActions(id: string) {
  const qc = useQueryClient();
  // Approving/rejecting changes requests, partner lists and dashboard counts.
  const refresh = () => qc.invalidateQueries();

  const approve = useMutation({
    mutationFn: (opts?: { skipDocuments?: boolean }) =>
      api<{ ok: true; partner_id: string }>(`${BASE}/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ skip_documents: !!opts?.skipDocuments }),
      }),
    onSuccess: refresh,
  });

  const reject = useMutation({
    mutationFn: (reason: string) =>
      api<{ ok: true }>(`${BASE}/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: refresh,
  });

  return { approve, reject };
}
