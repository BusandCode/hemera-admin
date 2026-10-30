import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { PRODUCT_COLUMNS, productInput, toApiProduct, type ProductDbRow } from '@/lib/admin/products';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.products.view');

    const { id } = await params;
    const db = adminClient();
    const { data, error } = await db.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    const row = data as ProductDbRow;
    const { data: store } = await db.from('stores').select('name').eq('id', row.store_id).maybeSingle();

    return NextResponse.json({ product: toApiProduct(row, (store as any)?.name ?? null) });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.products.edit');

    const { id } = await params;
    const { row, error: invalid } = productInput(await request.json());
    if (!row) return NextResponse.json({ error: invalid }, { status: 400 });

    const db = adminClient();
    const { error } = await db.from('products').update(row).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'product.update',
      targetType: 'product',
      targetId: id,
      meta: { name: row.name, price_kobo: row.price_kobo, in_stock: row.in_stock },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.products.delete');

    const { id } = await params;
    const db = adminClient();

    const { error } = await db.from('products').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'product.delete',
      targetType: 'product',
      targetId: id,
      meta: {},
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
