import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

async function loadProduct(db: any, id: string) {
  const { data: item, error } = await db
    .from('menu_items')
    .select(
      'id, partner_id, category_id, name, description, price, rating, eta_minutes, image_url, is_popular, is_available, todays_pick_order',
    )
    .eq('id', id)
    .maybeSingle();

  if (error || !item) return { item: null, error };

  const [partnerResult, categoryResult] = await Promise.all([
    db.from('partners').select('name').eq('id', item.partner_id).maybeSingle(),
    item.category_id
      ? db.from('menu_categories').select('title').eq('id', item.category_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    item: {
      id: item.id,
      partner_id: item.partner_id,
      partner_name: partnerResult.data?.name ?? null,
      category_id: item.category_id,
      category_title: categoryResult.data?.title ?? null,
      name: item.name,
      description: item.description,
      price: Number(item.price ?? 0),
      rating: Number(item.rating ?? 0),
      eta_minutes: item.eta_minutes,
      image_url: item.image_url,
      is_popular: !!item.is_popular,
      is_available: !!item.is_available,
      todays_pick_order: item.todays_pick_order,
    },
    error: null,
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'food');

    const { id } = await params;
    const db = adminClient();
    const { item, error } = await loadProduct(db, id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!item) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    return NextResponse.json({ product: item });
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
    requireScopeOrThrow(admin, 'food');

    const { id } = await params;
    const body = await request.json();
    const db = adminClient();

    const { error } = await db
      .from('menu_items')
      .update({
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
      .eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'product.update',
      targetType: 'menu_item',
      targetId: id,
      meta: { name: body.name, price: body.price },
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
    requireScopeOrThrow(admin, 'food');

    const { id } = await params;
    const db = adminClient();

    const { error } = await db.from('menu_items').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'product.delete',
      targetType: 'menu_item',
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
