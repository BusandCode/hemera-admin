'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useUserDetail } from '@/lib/queries/users';
import { formatNaira, formatDate, formatDateTime } from '@/lib/utils';
import { RoleBadges, type RoleBadge } from '@/components/admin/role-badges';
import { FullRecord } from '@/components/admin/full-record';

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useUserDetail(params?.id);

  if (isLoading) {
    return <div className="text-sm text-neutral-500">Loading…</div>;
  }
  if (error || !data) {
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'User not found.'}
      </div>
    );
  }

  const { user, addresses, recent_orders, recent_payments } = data;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/users"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to users
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E23A2E] text-lg font-bold text-white">
            {(user.full_name ?? 'U')
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-semibold text-neutral-900">
              {user.full_name ?? 'Unnamed user'}
            </h1>
            <p className="text-sm text-neutral-500">{user.email ?? '—'}</p>
            <div className="mt-2">
              <RoleBadges roles={(user as { roles?: RoleBadge[] }).roles} />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <div>
                <span className="text-neutral-500">Phone: </span>
                <span className="text-neutral-900">{user.phone ?? '—'}</span>
              </div>
              <div>
                <span className="text-neutral-500">Gender: </span>
                <span className="text-neutral-900 capitalize">
                  {user.gender ?? '—'}
                </span>
              </div>
              <div>
                <span className="text-neutral-500">Location: </span>
                <span className="text-neutral-900">
                  {user.lga && user.state ? `${user.lga}, ${user.state}` : '—'}
                </span>
              </div>
              <div>
                <span className="text-neutral-500">Joined: </span>
                <span className="text-neutral-900">
                  {formatDate(user.created_at)}
                </span>
              </div>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-neutral-500">
              Wallet
            </p>
            <p className="text-2xl font-semibold text-neutral-900">
              {formatNaira(user.wallet_balance_kobo)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Addresses">
          {addresses.length === 0 ? (
            <Empty>No saved addresses.</Empty>
          ) : (
            <ul className="space-y-3">
              {addresses.map((a) => (
                <li key={a.id} className="rounded-lg border border-neutral-100 p-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-neutral-900">
                      {a.label}
                    </span>
                    {a.is_default && (
                      <span className="rounded-full bg-[#E23A2E]/10 px-2 py-0.5 text-[10px] font-semibold text-[#E23A2E]">
                        DEFAULT
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-neutral-700">
                    {a.full_address}
                  </p>
                  {a.details && (
                    <p className="text-xs text-neutral-500">{a.details}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={`Recent orders (${recent_orders.length})`}>
          {recent_orders.length === 0 ? (
            <Empty>No orders yet.</Empty>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {recent_orders.map((o) => (
                <li
                  key={o.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-neutral-900">
                      {o.ref ?? o.id.slice(0, 8)}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {o.order_type} · {formatDate(o.created_at)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-neutral-900">
                      {formatNaira(o.total_kobo)}
                    </p>
                    <p className="text-xs capitalize text-neutral-500">
                      {o.status}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title={`Recent payments (${recent_payments.length})`}
          className="lg:col-span-2"
        >
          {recent_payments.length === 0 ? (
            <Empty>No payments yet.</Empty>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {recent_payments.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <p className="text-sm font-medium text-neutral-900">
                      {p.title ?? p.tx_ref ?? 'Payment'}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {p.purpose ?? '—'} · {formatDateTime(p.created_at)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-neutral-900">
                      {formatNaira(p.amount_kobo)}
                    </p>
                    <p className="text-xs capitalize text-neutral-500">
                      {p.status}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">Full record</h2>
          <p className="text-xs text-neutral-500">
            Everything saved for this account: login, profile, addresses, wallet, bank accounts, orders,
            payments, plans, referrals and support chat. Partner and admin details appear here too.
          </p>
        </div>
        <FullRecord userId={user.id} />
      </div>
    </div>
  );
}

function Card({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-neutral-200 bg-white p-5 ${className ?? ''}`}
    >
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
        {title}
      </h2>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-3 text-sm text-neutral-500">{children}</p>;
}