import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';

type PlanRow = {
  id: string;
  user_id: string;
  plan_name: string;
  locked_amount_kobo: number | string | null;
  balance_kobo: number | string | null;
  status: string;
  starts_at: string;
  ends_at: string;
  cancelled_at: string | null;
  meals_min: number | null;
  meals_max: number | null;
  delivery_window: string | null;
  exclusions: string | null;
  created_at: string;
};

function canViewEplan(admin: any): boolean {
  if (!admin) return false;
  if (admin.role === 'superadmin') return true;
  return can(admin, 'eplan.plans.view');
}

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    if (!canViewEplan(admin)) {
      return NextResponse.json({ error: 'You don\'t have permission for this (eplan.plans.view).' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'active'
      | 'cancelled'
      | 'completed';

    const db = adminClient();

    let query = db
      .from('eplan_plans')
      .select(
        'id, user_id, plan_name, locked_amount_kobo, balance_kobo, status, starts_at, ends_at, cancelled_at, meals_min, meals_max, delivery_window, exclusions, created_at',
        { count: 'exact' },
      );

    if (status !== 'all') query = query.eq('status', status);
    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data: plans, error: planError, count } = await query;
    if (planError) return NextResponse.json({ error: planError.message }, { status: 500 });

    const rows = (plans ?? []) as PlanRow[];
    const userIds = Array.from(new Set(rows.map((p) => p.user_id)));

    const [profilesResult, authResult, totalsResult] = await Promise.all([
      userIds.length
        ? db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      db.from('eplan_plans').select('status, locked_amount_kobo, balance_kobo'),
    ]);

    const profileMap = new Map<string, string | null>(
      (profilesResult.data ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );
    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) authMap.set(u.id, u.email ?? null);

    let enriched = rows.map((p) => {
      const locked = Number(p.locked_amount_kobo ?? 0);
      const balance = Number(p.balance_kobo ?? 0);
      return {
        id: p.id,
        user_id: p.user_id,
        user_name: profileMap.get(p.user_id) ?? null,
        user_email: authMap.get(p.user_id) ?? null,
        plan_name: p.plan_name,
        locked_amount_kobo: locked,
        balance_kobo: balance,
        spent_kobo: locked - balance,
        status: p.status,
        starts_at: p.starts_at,
        ends_at: p.ends_at,
        cancelled_at: p.cancelled_at,
        meals_min: p.meals_min,
        meals_max: p.meals_max,
        delivery_window: p.delivery_window,
        exclusions: p.exclusions,
        created_at: p.created_at,
      };
    });

    if (search) {
      const lc = search.toLowerCase();
      enriched = enriched.filter(
        (p) =>
          (p.user_name ?? '').toLowerCase().includes(lc) ||
          (p.user_email ?? '').toLowerCase().includes(lc) ||
          p.plan_name.toLowerCase().includes(lc) ||
          p.id.toLowerCase().includes(lc),
      );
    }

    const totals = {
      active_count: 0,
      active_locked_kobo: 0,
      active_balance_kobo: 0,
    };
    for (const row of (totalsResult.data ?? []) as any[]) {
      if (row.status === 'active') {
        totals.active_count++;
        totals.active_locked_kobo += Number(row.locked_amount_kobo ?? 0);
        totals.active_balance_kobo += Number(row.balance_kobo ?? 0);
      }
    }

    return NextResponse.json({
      rows: enriched,
      total: status === 'all' && !search ? count ?? enriched.length : enriched.length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
