import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { can, domainOf } from '@/lib/admin/permissions';
import { normalizeOrderStatus, isSubscriptionOrder } from '@/lib/orders/status';
import { canonicalStatus } from '@/lib/orders/admin-steps';
import { contactFor } from '@/lib/admin/order-contacts';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.orders.view', 'ewash.orders.view']);

    const { id } = await params;
    const db = adminClient();

    const { data: order, error } = await db
      .from('orders')
      .select(
        'id, user_id, order_type, status, total_kobo, metadata, created_at, status_updated_at, vendor_id, accepted_at',
      )
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    if (!can(admin, `${domainOf(order.order_type)}.orders.view`)) {
      return NextResponse.json({ error: "You don't have permission for this order." }, { status: 403 });
    }

    const [profileResult, authUserResult, partnerResult, storeResult] = await Promise.all([
      db.from('profiles').select('full_name').eq('id', order.user_id).maybeSingle(),
      db.auth.admin.getUserById(order.user_id),
      // The partner that took the order (E-Wash: the laundry that accepted it; E-Chop: the restaurant).
      (order as any).vendor_id
        ? db.from('vendors').select('*').eq('id', (order as any).vendor_id).maybeSingle()
        : Promise.resolve({ data: null }),
      (order as any).vendor_id
        ? db.from('stores').select('name').eq('vendor_id', (order as any).vendor_id).is('deleted_at', null).limit(1).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const pv: any = (partnerResult as any)?.data ?? null;

    // Address / email live in order_contacts (private to the customer); add them back for admin.
    const metadata = {
      ...((order.metadata ?? {}) as Record<string, unknown>),
      ...(await contactFor(db, order.id)),
    } as Record<string, unknown>;
    const rawLines = Array.isArray(metadata.lines) ? metadata.lines : [];

    return NextResponse.json({
      order: {
        id: order.id,
        ref: (metadata.ref as string | undefined) ?? null,
        order_type: order.order_type,
        status: order.status,
        canonical_status: canonicalStatus(order.status, order.order_type),
        total_kobo: Number(order.total_kobo ?? 0),
        user_id: order.user_id,
        user_name: profileResult.data?.full_name ?? null,
        user_email: (authUserResult as any)?.data?.user?.email ?? null,
        created_at: order.created_at,
        status_updated_at: order.status_updated_at,
        partner: pv
          ? {
              id: pv.id,
              name: (order.order_type === 'echop' ? (metadata.store_name as string | undefined) ?? (storeResult as any)?.data?.name : null) ?? pv.business_name ?? 'Partner',
              phone: pv.phone ?? null,
              kind: order.order_type === 'ewash' ? 'ewash' : 'echop',
              accepted_at: (order as any).accepted_at ?? null,
            }
          : null,
        is_subscription: isSubscriptionOrder(metadata),
        metadata,
        lines: rawLines.map((l: any) => ({
          name: l?.name ?? 'Item',
          qty: Number(l?.qty ?? 1),
          price: Number(l?.price ?? 0),
        })),
        address: (metadata.address as string | undefined) ?? null,
        slot: (metadata.slot as string | undefined) ?? null,
        payment_method: (metadata.payment_method as string | undefined) ?? null,
      },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[order detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
