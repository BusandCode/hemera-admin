import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { getDispatchBoard } from '@/lib/admin/dispatch';

// GET: the live dispatch board. POST { seen: 'all' | string[] }: mark alerts as seen.
export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.dispatch.view', 'ewash.dispatch.view']);
    const board: any = await getDispatchBoard(adminClient());
    // E-Chop and E-Wash deliveries are separate permissions.
    const seeChop = can(admin, 'echop.dispatch.view');
    const seeWash = can(admin, 'ewash.dispatch.view');
    if (!seeChop) board.checkouts = [];
    if (!seeWash) board.wash = [];
    if (!seeChop || !seeWash) {
      // Alerts only for the deliveries this admin can see.
      const visible = new Set<string>([
        ...(board.wash ?? []).map((o: any) => String(o.id)),
        ...(board.checkouts ?? []).flatMap((c: any) => (c.orders ?? c.restaurants ?? []).map((o: any) => String(o.id))),
      ]);
      board.alerts = (board.alerts ?? []).filter((a: any) => a.order_id && visible.has(String(a.order_id)));
    }
    return NextResponse.json(board);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[dispatch]', err);
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.dispatch.manage', 'ewash.dispatch.manage']);
    const body = await request.json().catch(() => ({}));
    const db = adminClient();
    let q = db.from('order_notifications').update({ seen_at: new Date().toISOString() }).eq('audience', 'admin').is('seen_at', null);
    if (Array.isArray(body?.seen)) q = q.in('id', body.seen.map(String));
    const { error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[dispatch seen]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
