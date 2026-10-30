import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { VENDOR_COLUMNS, type VendorRow } from '@/lib/admin/vendors';

// E-Wash partners (type=ewash) and E-Chop partners (type=echop), from `vendors`.
// Only approved partners are listed here (status active or suspended);
// pending and rejected ones live under Partner requests.
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get('type') === 'ewash' ? 'ewash' : 'echop') as 'echop' | 'ewash';

    const neededScope = `${type}.partners.view`;
    if (!can(admin, neededScope)) {
      return NextResponse.json({ error: `You don't have permission for this (${neededScope}).` }, { status: 403 });
    }

    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as 'all' | 'active' | 'suspended' | 'deleted';

    const db = adminClient();

    let query = db.from('vendors').select(`${VENDOR_COLUMNS}, deleted_at`).eq('category', type);
    if (status === 'deleted') query = query.not('deleted_at', 'is', null);
    else {
      query = query.is('deleted_at', null);
      if (status === 'active') query = query.eq('status', 'active');
      else if (status === 'suspended') query = query.eq('status', 'suspended');
      else query = query.in('status', ['active', 'suspended']);
    }

    if (search) query = query.ilike('business_name', `%${search}%`);
    query = query.order('business_name', { ascending: true });

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const vendors = (data ?? []) as VendorRow[];
    const vendorIds = vendors.map((v) => v.id);

    // E-Chop partners: store + product count from the partner app's stores/products.
    const storeByVendor = new Map<string, any>();
    const productCount = new Map<string, number>();
    if (type === 'echop' && vendorIds.length > 0) {
      const { data: stores } = await db
        .from('stores')
        .select('id, vendor_id, name, description, hours, status, logo_url, cover_url')
        .in('vendor_id', vendorIds)
        .is('deleted_at', null);
      for (const s of (stores ?? []) as any[]) storeByVendor.set(s.vendor_id, s);

      const storeIds = (stores ?? []).map((s: any) => s.id);
      if (storeIds.length > 0) {
        const { data: products } = await db
          .from('products')
          .select('store_id')
          .in('store_id', storeIds);
        for (const p of (products ?? []) as any[]) {
          productCount.set(p.store_id, (productCount.get(p.store_id) ?? 0) + 1);
        }
      }
    }

    const rows = vendors.map((v) => {
      const store = storeByVendor.get(v.id);
      return {
        id: v.id,
        name: v.business_name,
        type: v.category,
        status: v.status,
        tagline: store?.description ?? null,
        cuisine: null,
        address: v.address || null,
        state: v.state || null,
        lga: v.lga || null,
        phone: v.business_phone || null,
        email: v.business_email || null,
        image_url: store?.cover_url ?? store?.logo_url ?? v.logo_url ?? null,
        logo_url: v.logo_url ?? store?.logo_url ?? null,
        rating: 0,
        eta_minutes: 0,
        open_now: !!v.accepting_orders,
        is_active: v.status === 'active',
        review_count: 0,
        hours: store?.hours ?? null,
        store_status: store?.status ?? null,
        menu_item_count: store ? productCount.get(store.id) ?? 0 : 0,
        approved_at: v.approved_at,
        created_at: v.created_at,
        deleted_at: ((v as any).deleted_at as string | null) ?? null,
        removed: false,
      };
    });

    // Deleted tab: also partners erased by the old Delete button (login kept, business record gone).
    if (status === 'deleted') {
      const { data: gone } = await db
        .from('hemera_removed_partners')
        .select('user_id, email, business_name, category, removed_at')
        .order('removed_at', { ascending: false });
      const want = type === 'ewash' ? 'wash' : 'chop';
      for (const g of (gone ?? []) as any[]) {
        const cat = String(g.category ?? '').toLowerCase();
        if (cat && !cat.includes(want)) continue;
        if (search && !String(g.business_name ?? g.email ?? '').toLowerCase().includes(search.toLowerCase())) continue;
        rows.push({
          id: `removed:${g.user_id}`,
          user_id: g.user_id,
          name: g.business_name || g.email || 'Partner',
          type,
          status: 'deleted',
          email: g.email ?? null,
          phone: null,
          state: null,
          lga: null,
          logo_url: null,
          open_now: false,
          is_active: false,
          store_status: null,
          menu_item_count: 0,
          approved_at: null,
          created_at: g.removed_at,
          deleted_at: g.removed_at,
          removed: true,
        } as any);
      }
    }

    const totals = {
      total: rows.length,
      active: rows.filter((p) => p.is_active).length,
      suspended: rows.filter((p) => !p.is_active).length,
      open_now: rows.filter((p) => p.is_active && p.open_now).length,
      stores_pending: rows.filter((p) => p.store_status === 'pending').length,
    };

    return NextResponse.json({ rows, total: rows.length, totals });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partners list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
