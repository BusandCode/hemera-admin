'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  PackageCheck,
  Wallet,
  CreditCard,
  Store,
  Shirt,
  UtensilsCrossed,
  Inbox,
  Gift,
  Repeat,
  MessageSquare,
  Package,
  Bell,
  Shield,
  LogOut,
  UserCog,
  History,
  Settings,
  Menu,
  X,
  UserX,
  Truck,
  PiggyBank,
  Banknote,
  ClipboardCheck,
  TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { NavProgress } from '@/components/admin/nav-progress';
import { ActionAlert } from '@/components/admin/action-alert';
import { createClient } from '@/lib/supabase/client';

type AdminInfo = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  scopes: string[];
};

type NavItem = {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Visible if the admin has ANY of these exact permissions. */
  perm?: string[];
  superOnly?: boolean;
};

const NAV: NavItem[] = [
  { label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Users', href: '/admin/users', icon: Users, perm: ['support.customers.view'] },
  { label: 'Suspended Accounts', href: '/admin/suspended-accounts', icon: UserX, perm: ['support.customers.edit'] },
  { label: 'Orders', href: '/admin/orders', icon: ShoppingBag, perm: ['echop.orders.view', 'ewash.orders.view'] },
  { label: 'Dispatch', href: '/admin/dispatch', icon: Truck, perm: ['echop.dispatch.view', 'ewash.dispatch.view'] },
  { label: 'E-Wash Subscribers', href: '/admin/subscribers', icon: Repeat, perm: ['ewash.subscriptions.view'] },
  { label: 'E-Plan Orders', href: '/admin/eplan', icon: Gift, perm: ['eplan.plans.view'] },
  { label: 'Payments', href: '/admin/payments', icon: CreditCard, perm: ['finance.payments.view'] },
  { label: 'Customer Withdrawals', href: '/admin/withdrawals', icon: Wallet, perm: ['finance.customer_withdrawals.view'] },
  { label: 'Partner Withdrawals', href: '/admin/partner-payouts', icon: Banknote, perm: ['finance.partner_withdrawals.view'] },
  { label: 'Hemera Earnings', href: '/admin/earnings', icon: PiggyBank, perm: ['finance.earnings.view'] },
  { label: 'Partner Requests', href: '/admin/partner-requests', icon: Inbox, perm: ['echop.partners.view', 'ewash.partners.view'] },
  { label: 'E-Wash Partners', href: '/admin/partners/ewash', icon: Shirt, perm: ['ewash.partners.view'] },
  { label: 'E-Chop Partners', href: '/admin/partners/echop', icon: UtensilsCrossed, perm: ['echop.partners.view'] },
  { label: 'Food', href: '/admin/products', icon: Package, perm: ['echop.products.view'] },
  { label: 'Food Requests', href: '/admin/product-reviews', icon: ClipboardCheck, perm: ['echop.product_requests.view', 'echop.videos.view'] },
  { label: 'Hemera Trend', href: '/admin/trends', icon: TrendingUp, perm: ['echop.orders.view', 'echop.products.view', 'echop.videos.view'] },
  { label: 'Our Products', href: '/admin/shop-products', icon: Store, perm: ['shop.products.view'] },
  { label: 'Our Products Orders', href: '/admin/shop-orders', icon: PackageCheck, perm: ['shop.orders.view'] },
  { label: 'Support Chat', href: '/admin/support', icon: MessageSquare, perm: ['support.chat.view'] },
  { label: 'Notifications', href: '/admin/notifications', icon: Bell, perm: ['support.notifications.view'] },
  { label: 'Settings', href: '/admin/settings', icon: Settings, superOnly: true },
  { label: 'Pricing', href: '/admin/pricing', icon: Settings, superOnly: true },
  { label: 'Audit Log', href: '/admin/audit', icon: History, superOnly: true },
  { label: 'Admins', href: '/admin/admins', icon: UserCog, superOnly: true },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'denied' | 'anon'>('loading');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();

      const { data: { user } } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!user) {
        setStatus('anon');
        router.replace('/login');
        return;
      }

      const { data, error } = await supabase
        .from('admins')
        .select('id, email, full_name, role, scopes, status')
        .eq('user_id', user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data || data.status !== 'active') {
        setStatus('denied');
        return;
      }

      setAdmin({
        id: data.id,
        email: data.email,
        full_name: data.full_name,
        role: data.role,
        scopes: data.scopes ?? [],
      });
      setStatus('ok');
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6F4]">
        <div className="text-sm text-neutral-500">Loading dashboard…</div>
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] p-6">
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-xl">
          <h1 className="text-lg font-semibold text-neutral-900">
            Admin access required
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            You are signed in, but this account does not have admin access.
          </p>
          <button
            onClick={signOut}
            className="mt-4 inline-block rounded-lg bg-[#E23A2E] px-4 py-2 text-sm font-medium text-white hover:bg-[#C92E23]"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (status === 'anon' || !admin) {
    return null;
  }

  const isSuperadmin = admin.role === 'superadmin';

  const visibleNav = NAV.filter((item) => {
    if (item.superOnly) return isSuperadmin;
    if (!item.perm) return true;
    return isSuperadmin || item.perm.some((p) => admin.scopes.includes(p));
  });

  return (
    <div className="flex min-h-screen bg-[#F6F6F4]">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-[#0B1020] transition-transform lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#1F2540] px-5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E23A2E]" />
            <span className="text-sm font-bold tracking-[0.2em] text-white">
              HEMERA
            </span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="text-[#8A90A2] hover:text-white lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-4">
          {visibleNav.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(item.href + '/');
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[#1E2540] text-white'
                    : 'text-[#8A90A2] hover:bg-[#161B2E] hover:text-white',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#1F2540] p-3">
          <div className="mb-2 rounded-lg bg-[#161B2E] p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E23A2E] text-xs font-bold text-white">
                {admin.full_name
                  .split(' ')
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {admin.full_name}
                </p>
                <p className="truncate text-[10px] uppercase tracking-wider text-[#8A90A2]">
                  {admin.role.replace('_', ' ')}
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#8A90A2] transition-colors hover:bg-[#161B2E] hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-neutral-200 bg-white px-4 lg:px-6">
          <button
            onClick={() => setMobileOpen(true)}
            className="text-neutral-600 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex-1" />

          {isSuperadmin && (
            <span className="hidden items-center gap-1.5 rounded-full bg-[#E23A2E]/10 px-3 py-1 text-xs font-semibold text-[#E23A2E] sm:inline-flex">
              <Shield className="h-3 w-3" />
              Superadmin
            </span>
          )}

          <span className="text-xs text-neutral-500">{admin.email}</span>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
        <ActionAlert />
        <NavProgress />
      </div>
    </div>
  );
}