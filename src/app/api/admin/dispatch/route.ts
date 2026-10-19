import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';
import { getDispatchBoard } from '@/lib/admin/dispatch';

// GET: the live dispatch board. POST { seen: 'all' | string[] }: mark alerts as seen.
export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);
    return NextResponse.json(await getDispatchBoard(adminClient()));
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[dispatch]', err);
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);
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
