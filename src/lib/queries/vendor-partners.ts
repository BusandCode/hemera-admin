'use client';

// E-Wash and E-Chop partners, read from the `vendors` table via /api/admin/partners.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type PartnerType = 'ewash' | 'echop';
export type PartnerStatus = 'pending' | 'active' | 'suspended' | 'rejected' | 'deleted';

export type PartnerListRow = {
  id: string;
  name: string;
  type: PartnerType;
  status: PartnerStatus;
  is_active: boolean;
  open_now: boolean;
  phone: string | null;
  email: string | null;
  state: string | null;
  lga: string | null;
  logo_url: string | null;
  store_status: string | null;
  menu_item_count: number;
  approved_at: string | null;
  created_at: string;
  /** Set when the partner was deleted (they can be restored). */
  deleted_at?: string | null;
  /** Erased by the old Delete button: can't be restored, only allowed to register again. */
  removed?: boolean;
  user_id?: string;
};

export type PartnerDetail = {
  partner: {
    id: string;
    user_id: string;
    name: string;
    type: PartnerType;
    kind_label: string;
    status: PartnerStatus;
    is_active: boolean;
    open_now: boolean;
    owner_name: string | null;
    login_email: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    state: string | null;
    lga: string | null;
    logo_url: string | null;
    rejection_reason: string | null;
    approved_at: string | null;
    created_at: string;
    deleted_at?: string | null;
  };
  stats: { total: number; new: number; active: number; delivered: number; cancelled: number };
  earnings: { earnedKobo: number; pendingKobo: number; paidOutKobo: number; availableKobo: number };
  orders: {
    id: string;
    ref: string | null;
    status: string;
    stage: string;
    total_kobo: number;
    created_at: string;
  }[];
  payouts: {
    id: string;
    reference: string | null;
    amount_kobo: number;
    status: string;
    created_at: string;
    bank: string | null;
  }[];
  bank_accounts: {
    id: string;
    bank_name: string;
    account_name: string;
    account_number: string;
    is_default: boolean;
  }[];
  store: {
    id: string;
    name: string | null;
    description: string | null;
    address: string | null;
    hours: string | null;
    status: string | null;
    logo_url: string | null;
    cover_url: string | null;
    cuisines: string[] | null;
    price_level: string | null;
    /** Customers who added the restaurant to favourites. */
    followers?: number;
    rejection_reason: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
  } | null;
  products: {
    id: string;
    name: string;
    category: string;
    price_kobo: number;
    in_stock: boolean;
  }[];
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

export function usePartnersList(params: {
  type: PartnerType;
  status: 'all' | 'active' | 'suspended' | 'deleted';
  search: string;
}) {
  const qs = new URLSearchParams({ type: params.type, status: params.status, search: params.search });
  return useQuery({
    queryKey: ['vendor-partners', params],
    queryFn: () =>
      api<{
        rows: PartnerListRow[];
        total: number;
        totals: { total: number; active: number; suspended: number; open_now: number; stores_pending?: number };
      }>(`/api/admin/partners?${qs.toString()}`),
  });
}

export function usePartnerDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['vendor-partner', id],
    queryFn: () => api<PartnerDetail>(`/api/admin/partners/${id}`),
    enabled: !!id,
  });
}

export function usePartnerDetailActions(id: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries();

  const setActive = useMutation({
    mutationFn: (is_active: boolean) =>
      api(`/api/admin/partners/${id}`, { method: 'PATCH', body: JSON.stringify({ is_active }) }),
    onSuccess: refresh,
  });

  const setAccepting = useMutation({
    mutationFn: (open_now: boolean) =>
      api(`/api/admin/partners/${id}`, { method: 'PATCH', body: JSON.stringify({ open_now }) }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: () => api(`/api/admin/partners/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const setPayoutStatus = useMutation({
    mutationFn: (v: { payoutId: string; status: 'processing' | 'paid' | 'failed' }) =>
      api(`/api/admin/partners/${id}/payouts/${v.payoutId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: v.status }),
      }),
    onSuccess: refresh,
  });

  const reviewStore = useMutation({
    mutationFn: (v: { action: 'approve' | 'reject' | 'suspend'; reason?: string }) =>
      api(`/api/admin/partners/${id}/store`, { method: 'PATCH', body: JSON.stringify(v) }),
    onSuccess: refresh,
  });

  const restore = useMutation({
    mutationFn: () => api(`/api/admin/partners/${id}/restore`, { method: 'POST' }),
    onSuccess: refresh,
  });

  return { setActive, setAccepting, remove, restore, setPayoutStatus, reviewStore };
}
