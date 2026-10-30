import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { normalizeSubscriptionStatus } from '@/lib/subscriptions/status';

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
      return NextResponse.json({ error: 'You don\'t have permission for this (ewash.subscriptions.view).' }, { status: 403 });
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
      db
        .from('wash_plans')
        .select('id, plan_name, status, starts_at, ends_at, duration_months, rollover_pickups, rollover_items, rollover_large')
        .eq('user_id', order.user_id)
        .order('starts_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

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
        canonical_status: normalizeSubscriptionStatus(order.status),
        tx_ref: (meta.tx_ref as string | undefined) ?? null,
        created_at: order.created_at,
        metadata: meta,
      },
      plan: planResult.data ?? null,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[subscription detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
