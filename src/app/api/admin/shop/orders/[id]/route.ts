import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { SHOP_NEXT, needsShopUpdate, type ShopOrderStatus } from '@/lib/admin/shop';

// Move an Our Products order on: { status: 'processing' | 'shipped' | 'delivered' | 'cancelled', note }
// The customer is notified. Cancelling refunds the full amount to their wallet (once) and needs a reason.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'shop.orders.manage');
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { status?: string; note?: string };
    const next = String(body?.status ?? '') as ShopOrderStatus;
    const note = String(body?.note ?? '').trim().slice(0, 300);
    if (!['processing', 'shipped', 'delivered', 'cancelled'].includes(next)) {
      return NextResponse.json({ error: 'Choose a status.' }, { status: 400 });
    }
    if (next === 'cancelled' && note.length < 3) {
      return NextResponse.json({ error: 'Give a reason for cancelling (the customer sees it).' }, { status: 400 });
    }
    const db = adminClient();
    const { data: o, error: getErr } = await db.from('shop_orders').select('id, ref, status, total_kobo').eq('id', id).maybeSingle();
    if (getErr) return NextResponse.json({ error: needsShopUpdate(getErr.message) }, { status: 500 });
    if (!o) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    if (!SHOP_NEXT[(o as any).status as ShopOrderStatus]?.includes(next)) {
      return NextResponse.json({ error: `This order is ${(o as any).status}; it can't be changed to ${next}.` }, { status: 409 });
    }
    const { error } = await db
      .from('shop_orders')
      .update({ status: next, ...(note ? { status_note: note } : {}) })
      .eq('id', id)
      .eq('status', (o as any).status);
    if (error) {
      const m = error.message ?? '';
      return NextResponse.json({ error: m.includes(':') ? m.split(':').slice(1).join(':').trim() : m }, { status: 409 });
    }
    await writeAudit({
      admin: admin!,
      action: `shop_order.${next}`,
      targetType: 'shop_order',
      targetId: id,
      meta: { ref: (o as any).ref, from: (o as any).status, note: note || undefined, total_kobo: (o as any).total_kobo },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop order update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
