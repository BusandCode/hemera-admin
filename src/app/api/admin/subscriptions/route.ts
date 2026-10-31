import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { planForOrder, subscriptionStatus } from '@/lib/subscriptions/status';

type OrderRow = {
  id: string;
  user_id: string;
  status: string;
  total_kobo: number | string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    // Laundry or finance scope, or superadmin
    if (!(admin?.role === 'superadmin')) {
      if (!can(admin, 'ewash.subscriptions.view')) {
        return NextResponse.json(
          { error: 'You don\'t have access to this.' },
          { status: 403 },
        );
      }
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'active'
      | 'completed'
      | 'pending'
      | 'cancelled'
      | 'suspended';

    const db = adminClient();

    let query = db
      .from('orders')
      .select('id, user_id, status, total_kobo, metadata, created_at', { count: 'exact' })
      .eq('order_type', 'ewash')
      .eq('metadata->>kind', 'subscription');

    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    // With a status filter or search, filter everything first and page afterwards.
    const filterLater = status !== 'all' || !!search;
    if (!filterLater) query = query.range(from, to);

    const { data: orders, error: orderError, count } = await query;
    if (orderError) {
      return NextResponse.json({ error: orderError.message }, { status: 500 });
    }

    const rows = (orders ?? []) as OrderRow[];
    const userIds = Array.from(new Set(rows.map((r) => r.user_id)));

    const [{ data: profiles }, authResult, { data: totalsData }, { data: planRows }] = await Promise.all([
      userIds.length
        ? db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      db
        .from('orders')
        .select('status, user_id, created_at')
        .eq('order_type', 'ewash')
        .eq('metadata->>kind', 'subscription'),
      db.from('wash_plans').select('id, user_id, status, ends_at, starts_at, created_at'),
    ]);
    const plans = (planRows ?? []) as { id: string; user_id: string; status: string; ends_at: string; starts_at: string | null; created_at: string | null }[];

    const profileMap = new Map<string, string | null>(
      (profiles ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );

    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) authMap.set(u.id, u.email ?? null);

    let enriched = rows.map((r) => {
      const meta = (r.metadata ?? {}) as Record<string, unknown>;
      const plan = planForOrder(r, plans);
      const canonical = subscriptionStatus(r.status, plan);
      return {
        id: r.id,
        ref: (meta.ref as string | undefined) ?? null,
        user_id: r.user_id,
        user_name: profileMap.get(r.user_id) ?? null,
        user_email: authMap.get(r.user_id) ?? null,
        plan_id: (meta.plan_id as string | undefined) ?? null,
        plan_name: (meta.plan_id as string | undefined)
          ? String(meta.plan_id).charAt(0).toUpperCase() +
            String(meta.plan_id).slice(1).toLowerCase() +
            ' Plan'
          : null,
        duration_months: Number(meta.duration_months ?? 0) || null,
        amount_kobo: Number(r.total_kobo ?? 0),
        status: r.status,
        canonical_status: canonical,
        tx_ref: (meta.tx_ref as string | undefined) ?? null,
        created_at: r.created_at,
      };
    });

    if (status !== 'all') {
      enriched = enriched.filter((r) => r.canonical_status === status);
    }

    if (search) {
      const lc = search.toLowerCase();
      enriched = enriched.filter(
        (r) =>
          (r.ref ?? '').toLowerCase().includes(lc) ||
          (r.user_name ?? '').toLowerCase().includes(lc) ||
          (r.user_email ?? '').toLowerCase().includes(lc) ||
          (r.plan_name ?? '').toLowerCase().includes(lc),
      );
    }

    // Aggregate counts across the whole subscription table
    const totals = { active: 0, suspended: 0, completed: 0, pending: 0, cancelled: 0 };
    for (const row of (totalsData ?? []) as { status: string; user_id: string; created_at: string }[]) {
      totals[subscriptionStatus(row.status, planForOrder(row, plans))]++;
    }

    const filteredTotal = enriched.length;
    if (filterLater) enriched = enriched.slice(from, to + 1);

    return NextResponse.json({
      rows: enriched,
      total: filterLater ? filteredTotal : count ?? enriched.length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[subscriptions list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
