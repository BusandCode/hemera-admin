import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';

function canView(admin: any): boolean {
  if (!admin) return false;
  if (admin.role === 'superadmin') return true;
  return can(admin, 'eplan.plans.view');
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!canView(admin)) {
      return NextResponse.json({ error: 'You don\'t have permission for this (eplan.plans.view).' }, { status: 403 });
    }

    const { id } = await params;
    const db = adminClient();

    const { data: plan, error: planError } = await db
      .from('eplan_plans')
      .select(
        'id, user_id, plan_name, locked_amount_kobo, balance_kobo, status, starts_at, ends_at, cancelled_at, meals_min, meals_max, delivery_window, exclusions, created_at',
      )
      .eq('id', id)
      .maybeSingle();

    if (planError) return NextResponse.json({ error: planError.message }, { status: 500 });
    if (!plan) return NextResponse.json({ error: 'E-Plan not found' }, { status: 404 });

    const [profileResult, authResult, deliveriesResult] = await Promise.all([
      db.from('profiles').select('full_name').eq('id', plan.user_id).maybeSingle(),
      db.auth.admin.getUserById(plan.user_id),
      db
        .from('eplan_deliveries')
        .select('id, title, subtitle, status, delivered_at, created_at')
        .eq('plan_id', plan.id)
        .order('created_at', { ascending: true }),
    ]);

    const locked = Number(plan.locked_amount_kobo ?? 0);
    const balance = Number(plan.balance_kobo ?? 0);

    return NextResponse.json({
      plan: {
        id: plan.id,
        user_id: plan.user_id,
        user_name: profileResult.data?.full_name ?? null,
        user_email: (authResult as any)?.data?.user?.email ?? null,
        plan_name: plan.plan_name,
        locked_amount_kobo: locked,
        balance_kobo: balance,
        spent_kobo: locked - balance,
        status: plan.status,
        starts_at: plan.starts_at,
        ends_at: plan.ends_at,
        cancelled_at: plan.cancelled_at,
        meals_min: plan.meals_min,
        meals_max: plan.meals_max,
        delivery_window: plan.delivery_window,
        exclusions: plan.exclusions,
        created_at: plan.created_at,
      },
      deliveries: deliveriesResult.data ?? [],
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
