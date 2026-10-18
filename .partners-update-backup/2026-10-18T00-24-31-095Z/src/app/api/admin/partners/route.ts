import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    // Food scope reads echop, ewash scope reads ewash. Superadmin reads either.
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get('type') ?? 'echop') as 'echop' | 'ewash';

    const neededScope = type === 'echop' ? 'food' : 'ewash';
    if (
      !admin ||
      (admin.role !== 'superadmin' && !admin.scopes.includes(neededScope))
    ) {
      return NextResponse.json(
        { error: `Missing scope: ${neededScope}` },
        { status: 403 },
      );
    }

    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'active'
      | 'suspended';

    const db = adminClient();

    let query = db
      .from('partners')
      .select(
        'id, name, type, tagline, cuisine, address, state, lga, image_url, logo_url, rating, eta_minutes, open_now, is_active, review_count, hours',
      )
      .eq('type', type);

    if (status === 'active') query = query.eq('is_active', true);
    if (status === 'suspended') query = query.eq('is_active', false);

    if (search) query = query.ilike('name', `%${search}%`);

    query = query.order('name', { ascending: true });

    const { data: partners, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows = (partners ?? []) as any[];
    const partnerIds = rows.map((p) => p.id);

    // Menu item counts
    const itemCountMap = new Map<string, number>();
    if (partnerIds.length > 0) {
      const { data: items } = await db
        .from('menu_items')
        .select('partner_id')
        .in('partner_id', partnerIds);
      for (const it of (items ?? []) as any[]) {
        itemCountMap.set(it.partner_id, (itemCountMap.get(it.partner_id) ?? 0) + 1);
      }
    }

    const enriched = rows.map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      tagline: p.tagline,
      cuisine: p.cuisine,
      address: p.address,
      state: p.state,
      lga: p.lga,
      image_url: p.image_url,
      logo_url: p.logo_url,
      rating: Number(p.rating ?? 0),
      eta_minutes: p.eta_minutes ?? 0,
      open_now: !!p.open_now,
      is_active: p.is_active !== false,
      review_count: p.review_count ?? 0,
      hours: p.hours,
      menu_item_count: itemCountMap.get(p.id) ?? 0,
    }));

    const totals = {
      total: enriched.length,
      active: enriched.filter((p) => p.is_active).length,
      suspended: enriched.filter((p) => !p.is_active).length,
      open_now: enriched.filter((p) => p.open_now).length,
    };

    return NextResponse.json({ rows: enriched, total: enriched.length, totals });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partners list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
