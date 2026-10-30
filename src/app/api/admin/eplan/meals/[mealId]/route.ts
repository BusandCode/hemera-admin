import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { MEAL_COLUMNS, dbMessage, toKobo } from '@/lib/admin/eplan-meals';

const STATUSES = ['surprise_pending', 'in_transit', 'delivered', 'delivery_failed', 'cancelled'];

// Edit a meal and/or move it to the next status. The database checks the rules and charges the
// procurement cost (once) when the meal is marked Delivered or Delivery Missed.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ mealId: string }> }) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'eplan.meals.edit')) return NextResponse.json({ error: 'You don\'t have permission for E-Plan meals.' }, { status: 403 });
    const { mealId } = await params;
    const body = (await request.json().catch(() => ({}))) as any;

    const patch: Record<string, unknown> = {};
    if ('meal_name' in body) patch.meal_name = String(body.meal_name ?? '').trim() || null;
    if ('restaurant_name' in body) patch.restaurant_name = String(body.restaurant_name ?? '').trim() || null;
    if ('cost_naira' in body) {
      const k = toKobo(body.cost_naira);
      if (k === null) return NextResponse.json({ error: 'Enter a valid procurement cost.' }, { status: 400 });
      patch.amount_kobo = k;
    }
    if ('status' in body) {
      if (!STATUSES.includes(body.status)) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 });
      patch.status = body.status;
      if (body.status === 'delivery_failed') patch.failed_confirmed = body.confirm_failed === true;
    }
    if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 });

    const db = adminClient();
    const { data: before } = await db.from('eplan_deliveries').select('plan_id, status').eq('id', mealId).maybeSingle();
    if (!before) return NextResponse.json({ error: 'Meal not found' }, { status: 404 });

    const { data, error } = await db.from('eplan_deliveries').update(patch).eq('id', mealId).select(MEAL_COLUMNS).single();
    if (error) return NextResponse.json({ error: dbMessage(error.message) }, { status: 400 });

    await writeAudit({
      admin: admin!,
      action: patch.status && patch.status !== (before as any).status ? `eplan.meal_${patch.status}` : 'eplan.meal_edit',
      targetType: 'eplan',
      targetId: (before as any).plan_id,
      meta: { meal_id: mealId, from: (before as any).status, ...patch },
      request,
    });
    return NextResponse.json({ meal: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan meal update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
