import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import {
  normalizeOrderStatus,
  isSubscriptionOrder,
  type CanonicalOrderStatus,
} from '@/lib/orders/status';
import { canonicalStatus } from '@/lib/orders/admin-steps';

type OrderDbRow = {
  id: string;
  user_id: string;
  order_type: string;
  status: string;
  total_kobo: number | string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  status_updated_at: string | null;
  vendor_id?: string | null;
};

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.orders.view', 'ewash.orders.view']);

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const type = (searchParams.get('type') ?? 'all') as
      | 'all'
      | 'echop'
      | 'ewash'
      | 'eplan'
      | 'pay_per_order';
    const status = (searchParams.get('status') ?? 'all') as 'all' | CanonicalOrderStatus;

    const db = adminClient();

    let query = db
      .from('orders')
      .select(
        'id, user_id, order_type, status, total_kobo, metadata, created_at, status_updated_at, vendor_id',
        { count: 'exact' },
      );

    // Only the order types this admin may see (E-Chop and E-Wash are separate permissions).
    const seeChop = can(admin, 'echop.orders.view');
    const seeWash = can(admin, 'ewash.orders.view');
    if (!seeChop || !seeWash) {
      if ((type === 'echop' && !seeChop) || ((type === 'ewash' || type === 'pay_per_order') && !seeWash) || type === 'eplan') {
        return NextResponse.json({ error: "You don't have permission for these orders." }, { status: 403 });
      }
      query = query.eq('order_type', seeChop ? 'echop' : 'ewash');
    }

    // Type filter
    if (type === 'echop') query = query.eq('order_type', 'echop');
    if (type === 'ewash') query = query.eq('order_type', 'ewash');
    if (type === 'eplan') query = query.eq('metadata->>kind', 'eplan');
    if (type === 'pay_per_order') query = query.eq('order_type', 'ewash');

    // Exclude subscriptions from the default list — they're payments, not orders
      if (type === 'all' || type === 'echop' || type === 'ewash') {
      query = query.or('metadata->>kind.is.null,metadata->>kind.neq.subscription');
    }

    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data: orders, error: ordersError, count } = await query;
    if (ordersError) {
      return NextResponse.json({ error: ordersError.message }, { status: 500 });
    }

    const rows = (orders ?? []) as OrderDbRow[];
    const userIds = Array.from(new Set(rows.map((o) => o.user_id)));

    // Enrich with user info
    const [{ data: profiles }, authResult] = await Promise.all([
      userIds.length
        ? db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    // Partner names (the laundry that accepted / the restaurant).
    const vendorIds = Array.from(new Set(rows.map((o) => o.vendor_id).filter(Boolean))) as string[];
    const { data: vendorRows } = vendorIds.length
      ? await db.from('vendors').select('id, business_name').in('id', vendorIds)
      : { data: [] as any[] };
    const vendorMap = new Map<string, string>(((vendorRows ?? []) as any[]).map((v) => [v.id, v.business_name ?? 'Partner']));

    const profileMap = new Map<string, string | null>(
      (profiles ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );

    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) {
      authMap.set(u.id, u.email ?? null);
    }

    let enriched = rows.map((o) => ({
      id: o.id,
      ref: (o.metadata?.ref as string | undefined) ?? null,
      order_type: o.order_type,
      status: o.status,
      canonical_status: canonicalStatus(o.status, o.order_type),
      total_kobo: Number(o.total_kobo ?? 0),
      user_id: o.user_id,
      user_name: profileMap.get(o.user_id) ?? null,
      user_email: authMap.get(o.user_id) ?? null,
      partner_name: o.vendor_id
        ? (o.order_type === 'echop' ? (o.metadata?.store_name as string | undefined) : undefined) ?? vendorMap.get(o.vendor_id) ?? null
        : null,
      created_at: o.created_at,
      status_updated_at: o.status_updated_at,
      is_subscription: isSubscriptionOrder(o.metadata),
    }));

    // Filter by canonical status
    if (status !== 'all') {
      enriched = enriched.filter((o) => o.canonical_status === status);
    }

    // Client-side search on ref / user name / email
    if (search) {
      const lc = search.toLowerCase();
      enriched = enriched.filter(
        (o) =>
          (o.ref ?? '').toLowerCase().includes(lc) ||
          (o.user_name ?? '').toLowerCase().includes(lc) ||
          (o.user_email ?? '').toLowerCase().includes(lc) ||
          o.id.toLowerCase().includes(lc),
      );
    }

    const total =
      status === 'all' && !search ? count ?? enriched.length : enriched.length;

    return NextResponse.json({ rows: enriched, total });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[orders list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
