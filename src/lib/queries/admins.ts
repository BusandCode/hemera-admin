'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type AdminRole =
  | 'superadmin'
  | 'food_admin'
  | 'laundry_admin'
  | 'eplan_admin'
  | 'finance_admin'
  | 'support_admin'
  | 'vendor_manager'
  | 'store_admin';

export type AdminRow = {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: AdminRole;
  /** Every role (main role first). */
  roles: string[];
  /** Exact permissions, e.g. "echop.orders.view". */
  scopes: string[];
  status: 'invited' | 'active' | 'suspended' | 'deleted';
  invited_at: string;
  accepted_at: string | null;
  last_login_at: string | null;
  created_at: string;
};

export type AdminsResponse = {
  rows: AdminRow[];
  total: number;
};

export type AuditRow = {
  id: string;
  admin_id: string | null;
  admin_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  meta: Record<string, unknown>;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
};

export type AuditResponse = {
  rows: AuditRow[];
  total: number;
  actions: string[];
};

export const ROLE_OPTIONS: { value: AdminRole; label: string }[] = [
  { value: 'superadmin', label: 'Superadmin' },
  { value: 'food_admin', label: 'Food Domain Admin' },
  { value: 'laundry_admin', label: 'Laundry Domain Admin' },
  { value: 'eplan_admin', label: 'E-Plan Domain Admin' },
  { value: 'finance_admin', label: 'Finance Admin' },
  { value: 'support_admin', label: 'Support Admin' },
  { value: 'vendor_manager', label: 'Vendor Manager' },
  { value: 'store_admin', label: 'Our Products Admin' },
];

export const SCOPE_OPTIONS = [
  'admin',
  'food',
  'ewash',
  'eplan',
  'finance',
  'support',
  'vendors',
  'notifications',
  'pricing',
  'audit',
] as const;

export function useAdmins() {
  return useQuery<AdminsResponse>({
    queryKey: ['admin', 'admins'],
    queryFn: async () => {
      const res = await fetch('/api/admin/admins', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load admins (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useAdminDetail(id: string | undefined) {
  return useQuery<{ admin: AdminRow }>({
    queryKey: ['admin', 'admins', id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/admin/admins/${id}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load admin (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useInviteAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: {
      email: string;
      full_name: string;
      phone: string | null;
      role: AdminRole;
      roles: string[];
      scopes: string[];
      initialPassword?: string;
    }) => {
      const res = await fetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'admins'] });
    },
  });
}

export function useUpdateAdmin(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: {
      role?: AdminRole;
      roles?: string[];
      scopes?: string[];
      status?: 'active' | 'suspended';
      full_name?: string;
      phone?: string | null;
    }) => {
      const res = await fetch(`/api/admin/admins/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Update failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'admins'] });
    },
  });
}

export function useAdminActions(id: string) {
  const qc = useQueryClient();

  const resetPassword = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/admins/${id}/reset-password`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed (${res.status})`);
      }
      return res.json();
    },
  });

  const revokeSessions = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/admins/${id}/revoke-sessions`, {
        method: 'POST',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed (${res.status})`);
      }
      return res.json();
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/admins/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Delete failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'admins'] });
    },
  });

  return { resetPassword, revokeSessions, remove };
}

export function useAuditLog(params: {
  page: number;
  pageSize: number;
  search: string;
  action: string;
  targetType: string;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    action: params.action,
    targetType: params.targetType,
  });

  return useQuery<AuditResponse>({
    queryKey: ['admin', 'audit', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/audit?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load audit log (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}
