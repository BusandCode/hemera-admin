'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useUsersWithRoles, type UserRoleFilter } from '@/lib/queries/users-roles';
import { RoleBadges } from '@/components/admin/role-badges';
import { formatNaira, formatDate } from '@/lib/utils';
import { ACCOUNT_STATUS_LABEL, type AccountStatus } from '@/lib/admin/account-status';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 25;

type StatusTab = 'all' | 'active' | 'suspended' | 'deleted';
const STATUS_TABS: { key: StatusTab; label: string; count: 'all' | 'active' | 'inactive' | 'deleted' }[] = [
  { key: 'all', label: 'All', count: 'all' },
  { key: 'active', label: 'Active', count: 'active' },
  { key: 'suspended', label: 'Suspended', count: 'inactive' },
  { key: 'deleted', label: 'Deleted', count: 'deleted' },
];

const ROLE_TABS: { key: UserRoleFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'customer', label: 'Customers' },
  { key: 'partner', label: 'Partners' },
  { key: 'admin', label: 'Admins' },
];

export default function UsersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusTab>('all');
  const [role, setRole] = useState<UserRoleFilter>('all');

  const { data, isLoading, error } = useUsersWithRoles({
    page,
    pageSize: PAGE_SIZE,
    search,
    status,
    role,
  });
  const counts = data?.counts;

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Users</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {total} {total === 1 ? 'user' : 'users'} on Hemera
          </p>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {ROLE_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setRole(t.key);
              setPage(1);
            }}
            className={
              role === t.key
                ? 'whitespace-nowrap rounded-md bg-[#E23A2E] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
            }
          >
            {t.label}
            {counts ? <span className="ml-1 opacity-70">{counts[t.key] ?? 0}</span> : null}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Search by name, email or phone"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
          {STATUS_TABS.map((s) => (
            <button
              key={s.key}
              onClick={() => {
                setStatus(s.key);
                setPage(1);
              }}
              className={
                status === s.key
                  ? 'rounded-md bg-chrome px-3 py-1.5 text-xs font-medium text-white'
                  : 'rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
              }
            >
              {s.label}
              {data?.statusCounts ? <span className="ml-1 opacity-70">{data.statusCounts[s.count] ?? 0}</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3 text-right">Wallet</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Joined</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                  No users match your filters.
                </td>
              </tr>
            )}
            {rows.map((u) => (
              <tr
                key={u.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/users/${u.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {u.full_name ?? 'Unnamed'}
                  </Link>
                  <div className="text-xs capitalize text-neutral-500">
                    {u.business_name ?? u.gender ?? '—'}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <RoleBadges roles={u.roles} />
                </td>
                <td className="px-4 py-3">
                  <div className="text-neutral-900">{u.email ?? '—'}</div>
                  <div className="text-xs text-neutral-500">{u.phone ?? '—'}</div>
                </td>
                <td className="px-4 py-3 text-neutral-700">
                  {u.lga && u.state ? `${u.lga}, ${u.state}` : u.state || u.lga || (
                    <span className="text-xs text-neutral-400">No address saved</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(u.wallet_balance_kobo)}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={u.status} />
                </td>
                <td className="px-4 py-3 text-neutral-500">
                  {formatDate(u.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-neutral-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const STATUS_STYLE: Record<AccountStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  inactive: 'bg-red-50 text-red-700 ring-red-200',
  deleted: 'bg-neutral-100 text-neutral-600 ring-neutral-300',
};

function StatusPill({ status }: { status: AccountStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${STATUS_STYLE[status] ?? STATUS_STYLE.active}`}>
      {ACCOUNT_STATUS_LABEL[status] ?? 'Active'}
    </span>
  );
}