import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import {
  statusesForType,
  type CanonicalOrderStatus,
} from '@/lib/orders/status';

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

// Extra steps used by the Dispatch page: E-Wash "received at the laundry" and "ready".
const EXTRA_STATUSES: Record<'echop' | 'ewash', string[]> = { echop: [], ewash: ['at_laundry', 'ready'] };

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);

    const { id } = await params;
    const body = await request.json();
    const next = String(body?.status ?? '') as CanonicalOrderStatus;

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

    const type: 'echop' | 'ewash' =
      current.order_type === 'ewash' ? 'ewash' : 'echop';

    const allowed: string[] = [...(statusesForType(type) as string[]), ...EXTRA_STATUSES[type]];
    if (!allowed.includes(next)) {
      return NextResponse.json(
        {
          error: `Invalid status for ${type}. Must be one of: ${allowed.join(', ')}`,
        },
        { status: 400 },
      );
    }

    const rawStatus = RAW_BY_TYPE[type][next];
    if (!rawStatus) {
      return NextResponse.json(
        { error: `No raw mapping for ${type}/${next}` },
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
