'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, MessageSquare } from 'lucide-react';
import { useConversations } from '@/lib/queries/support';
import { formatDateTime } from '@/lib/utils';
import { Input } from '@/components/ui/input';

export default function SupportPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = useConversations({ search });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const awaiting = data?.awaiting_count ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Support Chat</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {total} {total === 1 ? 'conversation' : 'conversations'} ·{' '}
          <span className={awaiting > 0 ? 'font-medium text-amber-700' : ''}>
            {awaiting} awaiting reply
          </span>
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Search by user name, email, or message"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Last message</th>
              <th className="px-4 py-3 text-right">Messages</th>
              <th className="px-4 py-3">Last activity</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-neutral-500">
                  <MessageSquare className="mx-auto mb-2 h-6 w-6 text-neutral-300" />
                  No conversations yet.
                </td>
              </tr>
            )}
            {rows.map((c) => (
              <tr
                key={c.user_id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/support/${c.user_id}`}
                    className="flex items-center gap-2 font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {c.awaiting_reply && (
                      <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
                    )}
                    {c.user_name ?? '—'}
                  </Link>
                  <div className="text-xs text-neutral-500">{c.user_email ?? '—'}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="max-w-md truncate text-neutral-700">
                    {c.last_sender === 'agent' && (
                      <span className="mr-1 text-xs text-neutral-500">You:</span>
                    )}
                    {c.last_message ?? '—'}
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-neutral-700">
                  {c.message_count}
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {c.last_message_at ? formatDateTime(c.last_message_at) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
