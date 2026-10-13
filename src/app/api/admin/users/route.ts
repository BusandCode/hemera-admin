import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';

type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  gender: string | null;
  photo_url: string | null;
  created_at: string;
};

type AddressRow = {
  user_id: string;
  state: string | null;
  lga: string | null;
  is_default: boolean;
};

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as 'all' | 'active' | 'suspended';

    const db = adminClient();

    let query = db
      .from('profiles')
      .select('id, full_name, phone, gender, photo_url, created_at', { count: 'exact' });

    if (search) {
      const term = `%${search}%`;
      query = query.or(`full_name.ilike.${term},phone.ilike.${term}`);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.order('created_at', { ascending: false }).range(from, to);

    const { data: profiles, error: profileError, count } = await query;
    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }

    const rows = (profiles ?? []) as ProfileRow[];
    const userIds = rows.map((p) => p.id);

    if (userIds.length === 0) {
      return NextResponse.json({ rows: [], total: count ?? 0 });
    }

    const [{ data: wallets }, { data: addresses }, authUsersResult] = await Promise.all([
      db.from('wallets').select('user_id, balance_kobo').in('user_id', userIds),
      db
        .from('addresses')
        .select('user_id, state, lga, is_default')
        .in('user_id', userIds)
        .eq('is_default', true),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    const walletMap = new Map<string, number>(
      (wallets ?? []).map((w: any) => [w.user_id, Number(w.balance_kobo ?? 0)]),
    );

    const addressMap = new Map<string, AddressRow>(
      ((addresses ?? []) as AddressRow[]).map((a) => [a.user_id, a]),
    );

    const authList: any[] = (authUsersResult as any)?.data?.users ?? [];
    const authMap = new Map<string, { email: string | null; banned: boolean }>();
    for (const u of authList) {
      const banned =
        !!u.banned_until && new Date(u.banned_until).getTime() > Date.now();
      authMap.set(u.id, { email: u.email ?? null, banned });
    }

    let enriched = rows.map((p) => {
      const auth = authMap.get(p.id);
      const addr = addressMap.get(p.id);
      return {
        id: p.id,
        full_name: p.full_name,
        email: auth?.email ?? null,
        phone: p.phone,
        gender: p.gender,
        photo_url: p.photo_url,
        state: addr?.state ?? null,
        lga: addr?.lga ?? null,
        wallet_balance_kobo: walletMap.get(p.id) ?? 0,
        status: (auth?.banned ? 'suspended' : 'active') as 'active' | 'suspended',
        created_at: p.created_at,
      };
    });

    if (status !== 'all') {
      enriched = enriched.filter((u) => u.status === status);
    }

    if (search) {
      const lc = search.toLowerCase();
      enriched = enriched.filter(
        (u) =>
          (u.full_name ?? '').toLowerCase().includes(lc) ||
          (u.phone ?? '').toLowerCase().includes(lc) ||
          (u.email ?? '').toLowerCase().includes(lc),
      );
    }

    return NextResponse.json({
      rows: enriched,
      total: status === 'all' && !search ? count ?? enriched.length : enriched.length,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[users list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

