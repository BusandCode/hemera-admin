import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { needsShopUpdate, shopProductInput } from '@/lib/admin/shop';

// Our Products: every product (live and hidden).
export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'shop.products.view');
    const db = adminClient();
    const { data, error } = await db
      .from('shop_products')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: needsShopUpdate(error.message) }, { status: 500 });
    return NextResponse.json({ rows: (data ?? []).map((r: any) => ({ ...r, price_kobo: Number(r.price_kobo) })) });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop products]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'shop.products.create');
    const { row, error: invalid } = shopProductInput(await request.json().catch(() => ({})));
    if (!row) return NextResponse.json({ error: invalid }, { status: 400 });
    const db = adminClient();
    const { data, error } = await db.from('shop_products').insert(row).select('*').single();
    if (error) return NextResponse.json({ error: needsShopUpdate(error.message) }, { status: 500 });
    await writeAudit({ admin: admin!, action: 'shop_product.create', targetType: 'shop_product', targetId: data.id, meta: { name: row.name, price_kobo: row.price_kobo }, request });
    return NextResponse.json({ product: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop product create]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
