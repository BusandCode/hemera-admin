'use client';

import Link from 'next/link';
import { Bell, Plus, Tag } from 'lucide-react';
import { useCampaigns } from '@/lib/queries/notifications';
import { formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export default function NotificationsPage() {
  const { data, isLoading, error } = useCampaigns();
  const rows = data?.rows ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Notifications</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {rows.length} {rows.length === 1 ? 'campaign' : 'campaigns'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/promotions">
            <Button variant="outline">
              <Tag className="mr-2 h-4 w-4" />
              Promo codes
            </Button>
          </Link>
          <Link href="/admin/notifications/new">
            <Button className="bg-[#E23A2E] text-white hover:bg-[#C92E23]">
              <Plus className="mr-2 h-4 w-4" />
              New campaign
            </Button>
          </Link>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Recipients</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Sent</th>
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
                  <Bell className="mx-auto mb-2 h-6 w-6 text-neutral-300" />
                  No campaigns yet.
                </td>
              </tr>
            )}
            {rows.map((c) => (
              <tr
                key={c.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/notifications/${c.id}`}
                    className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {c.title}
                  </Link>
                  <div className="max-w-md truncate text-xs text-neutral-500">{c.body}</div>
                </td>
                <td className="px-4 py-3 capitalize text-neutral-700">{c.category}</td>
                <td className="px-4 py-3 text-right text-neutral-700">
                  {c.recipient_count}
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={c.status} />
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {c.sent_at ? formatDateTime(c.sent_at) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles =
    status === 'sent'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : status === 'sending'
        ? 'bg-blue-50 text-blue-700 ring-blue-200'
        : status === 'failed'
          ? 'bg-red-50 text-red-700 ring-red-200'
          : 'bg-neutral-100 text-neutral-700 ring-neutral-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${styles}`}
    >
      {status}
    </span>
  );
}
