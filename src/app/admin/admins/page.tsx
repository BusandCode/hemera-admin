'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Shield } from 'lucide-react';
import { useAdmins } from '@/lib/queries/admins';
import { formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { roleLabel } from '@/lib/admin/permissions';

export default function AdminsPage() {
  const { data, isLoading, error } = useAdmins();
  const rows = data?.rows ?? [];
  const [showInvite, setShowInvite] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Admins</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {rows.length} {rows.length === 1 ? 'admin' : 'admins'} with dashboard access
          </p>
        </div>
        <Link href="/admin/admins/new">
          <Button className="bg-[#E23A2E] text-white hover:bg-[#C92E23]">
            <Plus className="mr-2 h-4 w-4" />
            Invite admin
          </Button>
        </Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Roles &amp; access</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last login</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-neutral-500">
                  No admins yet.
                </td>
              </tr>
            )}
            {rows.map((a) => (
              <tr
                key={a.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/admins/${a.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {a.full_name}
                  </Link>
                  <div className="text-xs text-neutral-500">{a.email}</div>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 text-neutral-700">
                    {a.role === 'superadmin' && <Shield className="h-3 w-3 text-[#E23A2E]" />}
                    <span className="capitalize">{a.role.replace('_', ' ')}</span>
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {(a.role === 'superadmin' ? ['superadmin'] : a.roles?.length ? a.roles : [a.role]).map((r) => (
                      <span
                        key={r}
                        className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-600"
                      >
                        {roleLabel(r)}
                      </span>
                    ))}
                    {a.role !== 'superadmin' && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                        {new Set(a.scopes.filter((s) => s.includes('.')).map((s) => s.split('.').slice(0, 2).join('.'))).size} sections
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <AdminStatusPill status={a.status} />
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {a.last_login_at ? formatDateTime(a.last_login_at) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminStatusPill({ status }: { status: string }) {
  const styles =
    status === 'active'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'invited'
        ? 'bg-blue-50 text-blue-700 ring-blue-200'
        : status === 'suspended'
          ? 'bg-red-50 text-red-700 ring-red-200'
          : 'bg-neutral-100 text-neutral-600 ring-neutral-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {status}
    </span>
  );
}
