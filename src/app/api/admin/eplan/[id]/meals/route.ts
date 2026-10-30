import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { MEAL_COLUMNS, dbMessage, toKobo } from '@/lib/admin/eplan-meals';

// Meals of one E-Plan (newest first) + money held for meals on the way.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'eplan.meals.view')) return NextResponse.json({ error: 'You don\'t have permission for E-Plan meals.' }, { status: 403 });
    const { id } = await params;
    const db = adminClient();
    const [{ data, error }, { data: plan }] = await Promise.all([
      db.from('eplan_deliveries').select(MEAL_COLUMNS).eq('plan_id', id).order('created_at', { ascending: false }),
      db.from('eplan_plans').select('balance_kobo, status').eq('id', id).maybeSingle(),
    ]);
    if (error) {
      return NextResponse.json(
        { error: /meal_name|charged/.test(error.message) ? 'Run hemera_eplan_meals.sql first.' : error.message },
        { status: 500 },
      );
    }
    const meals = (data ?? []) as any[];
    const held = meals
      .filter((m) => m.status === 'in_transit' && !m.charged)
      .reduce((s, m) => s + Number(m.amount_kobo ?? 0), 0);
    const balance = Number((plan as any)?.balance_kobo ?? 0);
    return NextResponse.json({
      meals,
      summary: {
        balance_kobo: balance,
        held_kobo: held,
        free_kobo: Math.max(balance - held, 0),
        charged_kobo: meals.reduce((s, m) => s + Number(m.charged_kobo ?? 0), 0),
        delivered: meals.filter((m) => m.status === 'delivered').length,
        missed: meals.filter((m) => m.status === 'delivery_failed').length,
      },
      plan_status: (plan as any)?.status ?? null,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan meals]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

// Add a meal (Surprise Meal, or straight to On the Way when everything is filled in).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'eplan.meals.create')) return NextResponse.json({ error: 'You don\'t have permission for E-Plan meals.' }, { status: 403 });
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as any;
    const status = body?.status === 'in_transit' ? 'in_transit' : 'surprise_pending';
    const row: Record<string, unknown> = {
      plan_id: id,
      status,
      meal_name: String(body?.meal_name ?? '').trim() || null,
      restaurant_name: String(body?.restaurant_name ?? '').trim() || null,
      amount_kobo: toKobo(body?.cost_naira) ?? 0,
    };
    const db = adminClient();
    const { data, error } = await db.from('eplan_deliveries').insert(row).select(MEAL_COLUMNS).single();
    if (error) return NextResponse.json({ error: dbMessage(error.message) }, { status: 400 });
    await writeAudit({
      admin: admin!,
      action: 'eplan.meal_add',
      targetType: 'eplan',
      targetId: id,
      meta: { meal_id: (data as any).id, status, meal: row.meal_name, restaurant: row.restaurant_name, cost_kobo: row.amount_kobo },
      request,
    });
    return NextResponse.json({ meal: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan meal add]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
