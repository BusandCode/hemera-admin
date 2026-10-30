import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';

function canView(admin: any): boolean {
  if (!admin) return false;
  if (admin.role === 'superadmin') return true;
  return can(admin, 'eplan.payments.view');
}

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    if (!canView(admin)) {
      return NextResponse.json({ error: 'You don\'t have permission for this (eplan.payments.view).' }, { status: 403 });
    }

    const db = adminClient();

    const { data: plans, error } = await db
      .from('eplan_plans')
      .select(
        'id, user_id, plan_name, locked_amount_kobo, balance_kobo, status, starts_at, ends_at, cancelled_at, meals_min, meals_max, delivery_window, exclusions, created_at',
      )
      .eq('status', 'active')
      .order('balance_kobo', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows = (plans ?? []) as any[];
    const userIds = Array.from(new Set(rows.map((p) => p.user_id)));

    const [profilesResult, authResult] = await Promise.all([
      userIds.length
        ? db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    const profileMap = new Map<string, string | null>(
      (profilesResult.data ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );
    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) authMap.set(u.id, u.email ?? null);

    let total_locked = 0;
    let total_balance = 0;
    const enriched = rows.map((p) => {
      const locked = Number(p.locked_amount_kobo ?? 0);
      const balance = Number(p.balance_kobo ?? 0);
      total_locked += locked;
      total_balance += balance;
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

    return NextResponse.json({
      rows: enriched,
      total: enriched.length,
      totals: {
        funded_users: enriched.length,
        total_locked_kobo: total_locked,
        total_balance_kobo: total_balance,
      },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan wallet]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
