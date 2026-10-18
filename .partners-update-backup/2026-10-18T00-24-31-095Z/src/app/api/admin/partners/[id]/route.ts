import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

async function getPartnerRow(db: any, id: string) {
  const { data, error } = await db
    .from('partners')
    .select(
      'id, name, type, tagline, cuisine, address, state, lga, image_url, logo_url, rating, eta_minutes, open_now, is_active, review_count, hours',
    )
    .eq('id', id)
    .maybeSingle();
  return { data, error };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { data: partner, error } = await getPartnerRow(db, id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!partner) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });

    const neededScope = partner.type === 'echop' ? 'food' : 'ewash';
    if (admin.role !== 'superadmin' && !admin.scopes.includes(neededScope)) {
      return NextResponse.json({ error: `Missing scope: ${neededScope}` }, { status: 403 });
    }

    const [{ data: categories }, { data: menuItems }] = await Promise.all([
      db
        .from('menu_categories')
        .select('id, title, sort_order')
        .eq('partner_id', id)
        .order('sort_order', { ascending: true }),
      db
        .from('menu_items')
        .select('id, name, price, is_available, category_id')
        .eq('partner_id', id)
        .order('name'),
    ]);

    const itemCountByCat = new Map<string, number>();
    for (const it of (menuItems ?? []) as any[]) {
      if (it.category_id) {
        itemCountByCat.set(it.category_id, (itemCountByCat.get(it.category_id) ?? 0) + 1);
      }
    }

    return NextResponse.json({
      partner: {
        ...partner,
        rating: Number(partner.rating ?? 0),
        is_active: partner.is_active !== false,
        menu_item_count: (menuItems ?? []).length,
      },
      categories: ((categories ?? []) as any[]).map((c) => ({
        id: c.id,
        title: c.title,
        item_count: itemCountByCat.get(c.id) ?? 0,
      })),
      menu_items: ((menuItems ?? []) as any[]).map((i) => ({
        id: i.id,
        name: i.name,
        price: Number(i.price ?? 0),
        is_available: !!i.is_available,
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { data: partner } = await getPartnerRow(db, id);
    if (!partner) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });

    const neededScope = partner.type === 'echop' ? 'food' : 'ewash';
    if (admin.role !== 'superadmin' && !admin.scopes.includes(neededScope)) {
      return NextResponse.json({ error: `Missing scope: ${neededScope}` }, { status: 403 });
    }

    const body = await request.json();
    const update: Record<string, any> = {};
    if (body.is_active !== undefined) update.is_active = !!body.is_active;
    if (body.open_now !== undefined) update.open_now = !!body.open_now;

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    const { error } = await db.from('partners').update(update).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin,
      action: 'partner.update',
      targetType: 'partner',
      targetId: id,
      meta: update,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner patch]', err);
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

    const { error } = await db.from('partners').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'partner.delete',
      targetType: 'partner',
      targetId: id,
      meta: {},
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
