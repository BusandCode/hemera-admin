import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { PRODUCT_COLUMNS, productInput, toApiProduct, type ProductDbRow } from '@/lib/admin/products';

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.products.view');

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const availability = (searchParams.get('availability') ?? 'all') as 'all' | 'available' | 'unavailable';
    const category = searchParams.get('category') ?? '';

    const db = adminClient();

    // Approved food only. New / changed items from partners wait in Food Requests until approved.
    let query = db.from('products').select(PRODUCT_COLUMNS, { count: 'exact' }).eq('review_status', 'approved');
    if (availability === 'available') query = query.eq('in_stock', true);
    if (availability === 'unavailable') query = query.eq('in_stock', false);
    if (category) query = query.eq('category', category);
    if (search) query = query.ilike('name', `%${search}%`);

    const from = (page - 1) * pageSize;
    query = query.order('name', { ascending: true }).range(from, from + pageSize - 1);

    const { data, error, count } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const rows = (data ?? []) as ProductDbRow[];

    const storeIds = [...new Set(rows.map((r) => r.store_id))];
    const [{ data: stores }, { data: allStock }] = await Promise.all([
      storeIds.length
        ? db.from('stores').select('id, name').in('id', storeIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      db.from('products').select('in_stock').eq('review_status', 'approved'),
    ]);
    const storeName = new Map(((stores ?? []) as any[]).map((s) => [s.id, s.name as string]));

    const totals = { available: 0, unavailable: 0 };
    for (const r of (allStock ?? []) as any[]) {
      if (r.in_stock) totals.available++;
      else totals.unavailable++;
    }

    return NextResponse.json({
      rows: rows.map((r) => toApiProduct(r, storeName.get(r.store_id) ?? null)),
      total: count ?? rows.length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[products list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.products.create');

    const { row, error: invalid } = productInput(await request.json());
    if (!row) return NextResponse.json({ error: invalid }, { status: 400 });

    const db = adminClient();
    const { data, error } = await db.from('products').insert(row).select(PRODUCT_COLUMNS).single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'product.create',
      targetType: 'product',
      targetId: data.id,
      meta: { name: row.name, store_id: row.store_id, price_kobo: row.price_kobo },
      request,
    });

    return NextResponse.json({ product: toApiProduct(data as ProductDbRow, null) });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product create]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
