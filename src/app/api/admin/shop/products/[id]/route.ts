import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { needsShopUpdate, shopProductInput } from '@/lib/admin/shop';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'shop.products.edit');
    const { id } = await params;
    const { row, error: invalid } = shopProductInput(await request.json().catch(() => ({})), true);
    if (!row) return NextResponse.json({ error: invalid }, { status: 400 });
    if (Object.keys(row).length === 0) return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
    const db = adminClient();
    const { data, error } = await db.from('shop_products').update(row).eq('id', id).select('*').maybeSingle();
    if (error) return NextResponse.json({ error: needsShopUpdate(error.message) }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    await writeAudit({ admin: admin!, action: 'shop_product.update', targetType: 'shop_product', targetId: id, meta: row, request });
    return NextResponse.json({ product: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop product update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

// Orders keep their own copy of each product, so deleting a product never changes past orders.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'shop.products.delete');
    const { id } = await params;
    const db = adminClient();
    const { data, error } = await db.from('shop_products').delete().eq('id', id).select('id, name').maybeSingle();
    if (error) return NextResponse.json({ error: needsShopUpdate(error.message) }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    await writeAudit({ admin: admin!, action: 'shop_product.delete', targetType: 'shop_product', targetId: id, meta: { name: (data as any).name }, request });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop product delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
