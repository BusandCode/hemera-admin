'use client';

import { useState } from 'react';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuditLog } from '@/lib/queries/admins';
import { formatDateTime } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const PAGE_SIZE = 50;

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [targetType, setTargetType] = useState('');

  const { data, isLoading, error } = useAuditLog({
    page,
    pageSize: PAGE_SIZE,
    search,
    action,
    targetType,
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const actions = data?.actions ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Audit Log</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {total} {total === 1 ? 'entry' : 'entries'} — every admin action, in order
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Search by email, action or target id"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm"
        >
          <option value="">All actions</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={targetType}
          onChange={(e) => {
            setTargetType(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm"
        >
          <option value="">All targets</option>
          <option value="admin">Admin</option>
          <option value="order">Order</option>
          <option value="user">User</option>
          <option value="withdrawal">Withdrawal</option>
          <option value="eplan">E-Plan</option>
          <option value="promo_code">Promo code</option>
          <option value="notification_campaign">Campaign</option>
          <option value="vendor">Partner (approve, reject, suspend)</option>
          <option value="vendor_application">Partner request (old)</option>
          <option value="menu_item">Menu item</option>
          <option value="partner">Partner (old)</option>
          <option value="support_message">Support message</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Details</th>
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
                  No entries.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr
                key={r.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3 text-xs text-neutral-500 whitespace-nowrap">
                  {formatDateTime(r.created_at)}
                </td>
                <td className="px-4 py-3 text-neutral-700">{r.admin_email ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className="font-mono text-xs text-neutral-900">{r.action}</span>
                </td>
                <td className="px-4 py-3">
                  {r.target_type ? (
                    <>
                      <span className="text-xs text-neutral-500">{r.target_type}</span>
                      {r.target_id && (
                        <span className="ml-2 font-mono text-xs text-neutral-700">
                          {r.target_id.length > 16
                            ? r.target_id.slice(0, 12) + '…'
                            : r.target_id}
                        </span>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-4 py-3">
                  <pre className="max-w-md overflow-x-auto whitespace-pre-wrap break-words text-xs text-neutral-500">
                    {Object.keys(r.meta).length > 0 ? JSON.stringify(r.meta) : '—'}
                  </pre>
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
