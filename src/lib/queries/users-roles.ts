'use client';

// Users list with roles (customer / partner / admin) and a role filter, via /api/admin/users.
import { useQuery } from '@tanstack/react-query';
import type { RoleBadge } from '@/components/admin/role-badges';
import type { AccountStatus } from '@/lib/admin/account-status';

export type UserRoleFilter = 'all' | 'customer' | 'partner' | 'admin';

export type UserListRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  gender: string | null;
  photo_url: string | null;
  state: string | null;
  lga: string | null;
  wallet_balance_kobo: number;
  status: AccountStatus;
  business_name?: string | null;
  roles: RoleBadge[];
  created_at: string;
};

export function useUsersWithRoles(params: {
  page: number;
  pageSize: number;
  search: string;
  status: 'all' | 'active' | 'suspended' | 'deleted';
  role: UserRoleFilter;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
    role: params.role,
  });
  return useQuery({
    queryKey: ['users-with-roles', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users?${qs.toString()}`, { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as {
        rows: UserListRow[];
        total: number;
        counts: Record<UserRoleFilter, number>;
        statusCounts?: { all: number; active: number; inactive: number; deleted: number };
      };
    },
    // Accounts move between Active / Suspended / Deleted without reloading the page.
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}
