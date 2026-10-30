import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { ADMIN_STEPS, kindOf, normalizeStep, stepLabel } from '@/lib/orders/admin-steps';

/**
 * Canonical admin status → raw value the mobile app understands, per type.
 */
const RAW_BY_TYPE: Record<'echop' | 'ewash', Record<string, string>> = {
  echop: {
    pending: 'received',
    approved: 'confirmed',
    preparing: 'preparing',
    ready: 'ready',
    picked_up: 'picked-up',
    out_for_delivery: 'out-for-delivery',
    delivered: 'delivered',
    cancelled: 'cancelled',
  },
  ewash: {
    pending: 'scheduled',
    approved: 'confirmed',
    picked_up: 'picked-up',
    at_laundry: 'at_laundry',
    processing: 'processing',
    ready: 'ready',
    out_for_delivery: 'out-for-delivery',
    delivered: 'delivered',
    cancelled: 'cancelled',
  },
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.orders.manage', 'ewash.orders.manage']);

    const { id } = await params;
    const body = await request.json();
    const requested = String(body?.status ?? '');

    const db = adminClient();

    const { data: current, error: fetchError } = await db
      .from('orders')
      .select('id, order_type, status, metadata')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }
    if (!current) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const type = kindOf(current.order_type);
    if (!can(admin, `${type}.orders.manage`)) {
      return NextResponse.json({ error: "You don't have permission to change this order." }, { status: 403 });
    }
    const next = normalizeStep(type, requested);
    if (!next) {
      const name = type === 'ewash' ? 'E-Wash' : 'E-Chop';
      return NextResponse.json(
        {
          error: `"${requested || 'empty'}" is not a step for ${name} orders. Choose one of: ${ADMIN_STEPS[type].map(stepLabel).join(', ')}.`,
        },
        { status: 400 },
      );
    }

    const rawStatus = RAW_BY_TYPE[type][next];
    if (!rawStatus) {
      return NextResponse.json(
        { error: `${stepLabel(next)} can't be set on this order.` },
        { status: 400 },
      );
    }

    const { error: updateError } = await db
      .from('orders')
      .update({
        status: rawStatus,
        status_updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    await writeAudit({
      admin: admin!,
      action: 'order.status_change',
      targetType: 'order',
      targetId: id,
      meta: {
        order_type: type,
        from: current.status,
        to: rawStatus,
        canonical: next,
      },
      request,
    });

    return NextResponse.json({
      ok: true,
      status: rawStatus,
      order_type: type,
      canonical: next,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[order status update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
