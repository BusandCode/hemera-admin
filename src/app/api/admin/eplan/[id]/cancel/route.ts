import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';

function canCancel(admin: any): boolean {
  if (!admin) return false;
  if (admin.role === 'superadmin') return true;
  return can(admin, 'eplan.plans.manage');
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!canCancel(admin)) {
      return NextResponse.json({ error: 'You don\'t have permission for this (eplan.plans.manage).' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = String(body?.reason ?? '').trim() || 'Cancelled by admin';

    const db = adminClient();

    const { data: plan, error: fetchError } = await db
      .from('eplan_plans')
      .select('id, status, balance_kobo, user_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!plan) return NextResponse.json({ error: 'E-Plan not found' }, { status: 404 });
    if (plan.status !== 'active') {
      return NextResponse.json(
        { error: `Cannot cancel: status is "${plan.status}"` },
        { status: 400 },
      );
    }

    // Call the SECURITY DEFINER RPC — it handles the wallet refund
    const { error: rpcError } = await db.rpc('cancel_eplan', { p_plan_id: id });
    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 500 });
    }

    await writeAudit({
      admin: admin!,
      action: 'eplan.cancel',
      targetType: 'eplan',
      targetId: id,
      meta: {
        reason,
        refund_kobo: Number(plan.balance_kobo ?? 0),
        user_id: plan.user_id,
      },
      request,
    });

    return NextResponse.json({
      ok: true,
      refunded_kobo: Number(plan.balance_kobo ?? 0),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[eplan cancel]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
