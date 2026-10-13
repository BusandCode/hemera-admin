import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

type ProductDbRow = {
  id: string;
  partner_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  rating: number | null;
  eta_minutes: number | null;
  image_url: string | null;
  is_popular: boolean;
  is_available: boolean;
  todays_pick_order: number | null;
};

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'food');

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const availability = (searchParams.get('availability') ?? 'all') as
      | 'all'
      | 'available'
      | 'unavailable';
    const popularOnly = searchParams.get('popular') === '1';

    const db = adminClient();

    let query = db
      .from('menu_items')
      .select(
        'id, partner_id, category_id, name, description, price, rating, eta_minutes, image_url, is_popular, is_available, todays_pick_order',
        { count: 'exact' },
      );

    if (availability === 'available') query = query.eq('is_available', true);
    if (availability === 'unavailable') query = query.eq('is_available', false);
    if (popularOnly) query = query.eq('is_popular', true);

    if (search) query = query.ilike('name', `%${search}%`);

    query = query.order('name', { ascending: true });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data: items, error: itemsError, count } = await query;
    if (itemsError) return NextResponse.json({ error: itemsError.message }, { status: 500 });

    const rows = (items ?? []) as ProductDbRow[];

    const [{ data: partners }, { data: categories }, { data: allCounts }] = await Promise.all([
      db.from('partners').select('id, name'),
      db.from('menu_categories').select('id, title'),
      db.from('menu_items').select('is_available, is_popular'),
    ]);

    const partnerMap = new Map<string, string>();
    for (const p of (partners ?? []) as any[]) partnerMap.set(p.id, p.name);

    const categoryMap = new Map<string, string>();
    for (const c of (categories ?? []) as any[]) categoryMap.set(c.id, c.title);

    const enriched = rows.map((r) => ({
      id: r.id,
      partner_id: r.partner_id,
      partner_name: partnerMap.get(r.partner_id) ?? null,
      category_id: r.category_id,
      category_title: r.category_id ? categoryMap.get(r.category_id) ?? null : null,
      name: r.name,
      description: r.description,
      price: Number(r.price ?? 0),
      rating: Number(r.rating ?? 0),
      eta_minutes: r.eta_minutes,
      image_url: r.image_url,
      is_popular: !!r.is_popular,
      is_available: !!r.is_available,
      todays_pick_order: r.todays_pick_order,
    }));

    const totals = { available: 0, unavailable: 0, popular: 0 };
    for (const row of (allCounts ?? []) as any[]) {
      if (row.is_available) totals.available++;
      else totals.unavailable++;
      if (row.is_popular) totals.popular++;
    }

    return NextResponse.json({
      rows: enriched,
      total: count ?? enriched.length,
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
    requireScopeOrThrow(admin, 'food');

    const body = await request.json();
    const db = adminClient();

    const { data, error } = await db
      .from('menu_items')
      .insert({
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        partner_id: body.partner_id,
        category_id: body.category_id ?? null,
        name: body.name,
        description: body.description ?? '',
        price: Number(body.price ?? 0),
        rating: Number(body.rating ?? 4.5),
        eta_minutes: body.eta_minutes ?? null,
        image_url: body.image_url ?? '',
        is_popular: !!body.is_popular,
        is_available: !!body.is_available,
        todays_pick_order: body.todays_pick_order ?? null,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'product.create',
      targetType: 'menu_item',
      targetId: data.id,
      meta: { name: body.name, price: body.price },
      request,
    });

    return NextResponse.json({ product: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product create]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
