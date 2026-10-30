import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { can, domainOf, isSuperadmin } from '@/lib/admin/permissions';
import { ANY_ACCOUNT_VIEW } from '@/lib/admin/account-access';
import { getUserRoles, type RoleKey } from '@/lib/admin/user-roles';

// Every Hemera account (customer app, partner app and admin logins), with its roles.
// The list starts from the login accounts, so partners who never opened the customer app
// (and have no customer profile) still show up.

type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  gender: string | null;
  photo_url: string | null;
  created_at: string;
};

type AddressRow = { user_id: string; state: string | null; lga: string | null };

const MAX_ACCOUNTS = 20000;

async function listAllAuthUsers(db: any): Promise<any[]> {
  const all: any[] = [];
  for (let page = 1; all.length < MAX_ACCOUNTS; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const users = data?.users ?? [];
    all.push(...users);
    if (users.length < 1000) break;
  }
  return all;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ANY_ACCOUNT_VIEW);

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim().toLowerCase();
    const status = (searchParams.get('status') ?? 'all') as 'all' | 'active' | 'suspended';
    const role = (searchParams.get('role') ?? 'all') as 'all' | RoleKey;

    const db = adminClient();

    const [authUsers, profilesRes, vendorsRes] = await Promise.all([
      listAllAuthUsers(db),
      db.from('profiles').select('id, full_name, phone, gender, photo_url, created_at'),
      db.from('vendors').select('user_id, business_name, business_phone, state, lga, logo_url, category'),
    ]);
    if (profilesRes.error) return NextResponse.json({ error: profilesRes.error.message }, { status: 500 });

    const profileBy = new Map(((profilesRes.data ?? []) as ProfileRow[]).map((p) => [p.id, p]));
    const vendorBy = new Map(((vendorsRes.data ?? []) as any[]).map((v) => [v.user_id, v]));
    const roles = await getUserRoles(db, authUsers.map((u) => u.id));

    let rows = authUsers.map((u) => {
      const p = profileBy.get(u.id);
      const v = vendorBy.get(u.id);
      const banned = !!u.banned_until && new Date(u.banned_until).getTime() > Date.now();
      return {
        id: u.id as string,
        full_name:
          p?.full_name ?? (u.user_metadata?.full_name as string | undefined) ?? v?.business_name ?? null,
        email: (u.email as string | undefined) ?? null,
        phone: p?.phone || v?.business_phone || (u.phone as string | undefined) || null,
        gender: v ? null : p?.gender ?? null,          // partners never enter a gender
        photo_url: p?.photo_url || v?.logo_url || null,
        business_name: (v?.business_name as string | undefined) ?? null,
        state: null as string | null,
        lga: null as string | null,
        wallet_balance_kobo: 0,
        status: (banned ? 'suspended' : 'active') as 'active' | 'suspended',
        roles: roles.get(u.id) ?? [],
        created_at: (p?.created_at ?? u.created_at) as string,
      };
    });

    // Only the kinds of accounts this admin may see: customers, E-Chop partners, E-Wash partners
    // and admin logins are separate permissions.
    if (!isSuperadmin(admin)) {
      const seeCustomers = can(admin, 'support.customers.view');
      const seeChop = can(admin, 'echop.partners.view');
      const seeWash = can(admin, 'ewash.partners.view');
      rows = rows.filter((r) => {
        const keys = new Set(r.roles.map((x: any) => x.key));
        if (keys.has('admin')) return false;
        if (keys.has('partner')) return domainOf(vendorBy.get(r.id)?.category) === 'ewash' ? seeWash : seeChop;
        return seeCustomers;
      });
    }

    if (status !== 'all') rows = rows.filter((r) => r.status === status);
    if (search) {
      rows = rows.filter(
        (r) =>
          (r.full_name ?? '').toLowerCase().includes(search) ||
          (r.phone ?? '').toLowerCase().includes(search) ||
          (r.email ?? '').toLowerCase().includes(search),
      );
    }

    // Counts for the role tabs (after the status/search filters, before the role filter).
    const counts = { all: rows.length, customer: 0, partner: 0, admin: 0 };
    for (const r of rows) for (const k of new Set(r.roles.map((x) => x.key))) counts[k]++;

    if (role !== 'all') rows = rows.filter((r) => r.roles.some((x) => x.key === role));

    rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const total = rows.length;
    const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

    // Wallet and default address only for the rows on this page.
    const ids = pageRows.map((r) => r.id);
    if (ids.length) {
      const [{ data: wallets }, { data: addresses }] = await Promise.all([
        db.from('wallets').select('user_id, balance_kobo').in('user_id', ids),
        db
          .from('addresses')
          .select('user_id, state, lga, is_default, created_at')
          .in('user_id', ids)
          .order('created_at', { ascending: false }),
      ]);
      const walletBy = new Map(((wallets ?? []) as any[]).map((w) => [w.user_id, Number(w.balance_kobo ?? 0)]));
      // Location = the default address; if that has no state, the newest address that does.
      const addrBy = new Map<string, AddressRow>();
      const list = (addresses ?? []) as (AddressRow & { is_default: boolean })[];
      for (const a of [...list.filter((x) => x.is_default), ...list.filter((x) => !x.is_default)]) {
        if (!addrBy.has(a.user_id) && (a.state || a.lga)) addrBy.set(a.user_id, a);
      }
      for (const r of pageRows) {
        const v = vendorBy.get(r.id);
        r.wallet_balance_kobo = walletBy.get(r.id) ?? 0;
        // Partners without a saved address use their business location.
        r.state = addrBy.get(r.id)?.state ?? v?.state ?? null;
        r.lga = addrBy.get(r.id)?.lga ?? v?.lga ?? null;
      }
    }

    return NextResponse.json({ rows: pageRows, total, counts });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[users list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
