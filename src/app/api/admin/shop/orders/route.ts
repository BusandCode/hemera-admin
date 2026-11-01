import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { needsShopUpdate } from '@/lib/admin/shop';

// Our Products orders (separate from E-Chop / E-Wash / E-Plan orders), with the customer's details.
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'shop.orders.view');
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') ?? 'all';
    const search = (searchParams.get('search') ?? '').trim().toLowerCase();

    const db = adminClient();
    const { data, error } = await db.from('shop_orders').select('*').order('created_at', { ascending: false }).limit(1000);
    if (error) return NextResponse.json({ error: needsShopUpdate(error.message) }, { status: 500 });
    const all = (data ?? []) as any[];

    const ids = [...new Set(all.map((o) => o.user_id))];
    const [{ data: profiles }, emails] = await Promise.all([
      ids.length ? db.from('profiles').select('id, full_name, phone').in('id', ids) : Promise.resolve({ data: [] as any[] }),
      Promise.all(ids.slice(0, 300).map(async (id) => {
        const { data: u } = await db.auth.admin.getUserById(id);
        return [id, (u as any)?.user?.email ?? null] as const;
      })),
    ]);
    const pBy = new Map(((profiles ?? []) as any[]).map((p) => [p.id, p]));
    const eBy = new Map(emails);

    const counts: Record<string, number> = { all: all.length, paid: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0 };
    for (const o of all) counts[o.status] = (counts[o.status] ?? 0) + 1;

    let rows = all.map((o) => ({
      ...o,
      total_kobo: Number(o.total_kobo),
      subtotal_kobo: Number(o.subtotal_kobo),
      delivery_fee_kobo: Number(o.delivery_fee_kobo),
      refunded_kobo: Number(o.refunded_kobo ?? 0),
      customer: { name: pBy.get(o.user_id)?.full_name ?? null, email: eBy.get(o.user_id) ?? null, phone: o.phone || pBy.get(o.user_id)?.phone || null },
    }));
    if (status !== 'all') rows = rows.filter((o) => o.status === status);
    if (search) {
      rows = rows.filter((o) =>
        [o.ref, o.customer.name, o.customer.email, o.customer.phone, ...o.items.map((i: any) => i.name)]
          .some((v) => String(v ?? '').toLowerCase().includes(search)),
      );
    }
    const paidKobo = all.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total_kobo), 0);
    return NextResponse.json({ rows, counts, paid_kobo: paidKobo });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop orders]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
