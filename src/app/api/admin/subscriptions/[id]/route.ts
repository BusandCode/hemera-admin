import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { planForOrder, subscriptionStatus, type WashPlanRow } from '@/lib/subscriptions/status';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Not authorized' }, { status: 401 });
    }
    if (
      !can(admin, 'ewash.subscriptions.view')
    ) {
      return NextResponse.json({ error: 'You don\'t have access to this.' }, { status: 403 });
    }

    const { id } = await params;
    const db = adminClient();

    const { data: order, error } = await db
      .from('orders')
      .select('id, user_id, status, total_kobo, metadata, created_at')
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!order) return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });

    const meta = (order.metadata ?? {}) as Record<string, unknown>;

    const [profileResult, authResult, planResult] = await Promise.all([
      db.from('profiles').select('full_name').eq('id', order.user_id).maybeSingle(),
      db.auth.admin.getUserById(order.user_id),
      db.from('wash_plans').select('*').eq('user_id', order.user_id),
    ]);
    const plan = planForOrder(order, ((planResult.data ?? []) as WashPlanRow[]));

    return NextResponse.json({
      subscription: {
        id: order.id,
        ref: (meta.ref as string | undefined) ?? null,
        user_id: order.user_id,
        user_name: profileResult.data?.full_name ?? null,
        user_email: (authResult as any)?.data?.user?.email ?? null,
        plan_id: (meta.plan_id as string | undefined) ?? null,
        plan_name: (meta.plan_id as string | undefined)
          ? String(meta.plan_id).charAt(0).toUpperCase() +
            String(meta.plan_id).slice(1).toLowerCase() +
            ' Plan'
          : null,
        duration_months: Number(meta.duration_months ?? 0) || null,
        amount_kobo: Number(order.total_kobo ?? 0),
        status: order.status,
        canonical_status: subscriptionStatus(order.status, plan),
        tx_ref: (meta.tx_ref as string | undefined) ?? null,
        created_at: order.created_at,
        metadata: meta,
      },
      plan: plan ?? null,
      can_manage: can(admin, 'ewash.subscriptions.manage'),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[subscription detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

// Suspend / cancel / restore the customer's plan (e.g. during a dispute). Nothing is deleted.
//   PATCH { action: 'suspend' | 'cancel' | 'restore', reason }
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });
    if (!can(admin, 'ewash.subscriptions.manage')) {
      return NextResponse.json({ error: "You don't have access to this." }, { status: 403 });
    }
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { action?: string; reason?: string };
    const action = ['suspend', 'cancel', 'restore'].includes(String(body?.action)) ? String(body.action) : null;
    const reason = String(body?.reason ?? '').trim().slice(0, 300);
    if (!action) return NextResponse.json({ error: 'Choose suspend, cancel or restore.' }, { status: 400 });
    if (action !== 'restore' && reason.length < 3) {
      return NextResponse.json({ error: 'Give a reason (at least 3 characters). The customer sees it.' }, { status: 400 });
    }

    const db = adminClient();
    const { data: order } = await db.from('orders').select('id, user_id, metadata, created_at').eq('id', id).maybeSingle();
    if (!order) return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    const { data: plans } = await db.from('wash_plans').select('*').eq('user_id', order.user_id);
    const plan = planForOrder(order, (plans ?? []) as WashPlanRow[]);
    if (!plan) return NextResponse.json({ error: 'No plan found for this subscription.' }, { status: 404 });

    const { data, error } = await db.rpc('hemera_admin_wash_plan', { p_plan: plan.id, p_action: action, p_reason: reason || null });
    if (error) {
      const msg = error.message ?? '';
      if (/hemera_admin_wash_plan|function/.test(msg) && !msg.includes(':')) {
        return NextResponse.json({ error: 'Run the latest database update (hemera_account_and_plan_controls.sql) first.' }, { status: 500 });
      }
      return NextResponse.json({ error: msg.includes(':') ? msg.split(':').slice(1).join(':').trim() : msg }, { status: 409 });
    }

    await writeAudit({
      admin,
      action: `subscription.${action}`,
      targetType: 'subscription',
      targetId: id,
      meta: { plan_id: plan.id, plan_name: plan.plan_name, user_id: order.user_id, reason: reason || undefined },
      request,
    });
    return NextResponse.json({ ok: true, ...(data as object) });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[subscription action]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
