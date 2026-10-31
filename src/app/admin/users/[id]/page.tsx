'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useUserDetail } from '@/lib/queries/users';
import { formatNaira, formatDate, formatDateTime } from '@/lib/utils';
import { RoleBadges, type RoleBadge } from '@/components/admin/role-badges';
import { FullRecord } from '@/components/admin/full-record';
import { AccountControls } from '@/components/admin/account-controls';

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
  // Partner (Hemera Business) accounts: show business details, not customer ones like gender.
  const partner = (data as { partner?: PartnerInfo | null }).partner ?? null;
  const photo = (user as { photo_url?: string | null }).photo_url ?? null;
  const showCustomerCards =
    !partner || addresses.length > 0 || recent_orders.length > 0 || recent_payments.length > 0;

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
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className={`h-14 w-14 object-cover ${partner ? 'rounded-xl' : 'rounded-full'}`} />
          ) : (
            <div className={`flex h-14 w-14 items-center justify-center bg-[#E23A2E] text-lg font-bold text-white ${partner ? 'rounded-xl' : 'rounded-full'}`}>
              {((partner?.business_name ?? user.full_name) ?? 'U')
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
          )}
          <div className="flex-1">
            <h1 className="text-xl font-semibold text-neutral-900">
              {partner?.business_name ?? user.full_name ?? 'Unnamed user'}
            </h1>
            <p className="text-sm text-neutral-500">
              {partner ? `${user.full_name ?? 'Owner'} · ${user.email ?? '—'}` : user.email ?? '—'}
            </p>
            <div className="mt-2">
              <RoleBadges roles={(user as { roles?: RoleBadge[] }).roles} />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <div>
                <span className="text-neutral-500">Phone: </span>
                <span className="text-neutral-900">{user.phone ?? '—'}</span>
              </div>
              {partner ? (
                <>
                  <div>
                    <span className="text-neutral-500">Business email: </span>
                    <span className="text-neutral-900">{partner.business_email ?? '—'}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500">Address: </span>
                    <span className="text-neutral-900">{partner.address ?? '—'}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500">Partner: </span>
                    <span className="text-neutral-900 capitalize">{partner.kind_label} · {partner.status}</span>
                  </div>
                </>
              ) : (
                <div>
                  <span className="text-neutral-500">Gender: </span>
                  <span className="text-neutral-900 capitalize">
                    {user.gender ?? '—'}
                  </span>
                </div>
              )}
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
          {partner ? (
            <Link
              href={`/admin/partners/${partner.category === 'ewash' ? 'ewash' : 'echop'}/${partner.id}`}
              className="shrink-0 rounded-lg bg-[#0B1020] px-4 py-2 text-sm font-medium text-white hover:bg-[#1C2440]"
            >
              Open partner page
            </Link>
          ) : (
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-neutral-500">
                Wallet
              </p>
              <p className="text-2xl font-semibold text-neutral-900">
                {formatNaira(user.wallet_balance_kobo)}
              </p>
            </div>
          )}
        </div>
        {user.is_admin_login ? (
          <p className="mt-5 border-t border-neutral-100 pt-4 text-xs text-neutral-500">
            This is an admin login. Manage it under Admins.
          </p>
        ) : (
          <AccountControls
            userId={user.id}
            name={partner?.business_name ?? user.full_name ?? 'this account'}
            status={user.status}
            walletKobo={user.wallet_balance_kobo}
            isPartner={!!partner}
          />
        )}
      </div>

      {showCustomerCards && (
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
      )}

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

type PartnerInfo = {
  id: string;
  business_name: string | null;
  category: string | null;
  kind_label: string;
  status: string | null;
  business_email: string | null;
  business_phone: string | null;
  address: string | null;
  state: string | null;
  lga: string | null;
  logo_url: string | null;
};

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