import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can, domainOf } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import {
  VENDOR_COLUMNS,
  authInfo,
  computeEarnings,
  hasScope,
  partnerLabel,
  scopeFor,
  toStage,
  type VendorRow,
} from '@/lib/admin/vendors';

async function loadVendor(db: any, id: string) {
  const { data, error } = await db.from('vendors').select(VENDOR_COLUMNS).eq('id', id).maybeSingle();
  return { vendor: data as VendorRow | null, error };
}

// One partner, in the same shape as the Hemera Business app:
// business info, home stats, orders, earnings + payouts, bank account, store + menu (E-Chop).
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { vendor: v, error } = await loadVendor(db, id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });

    const neededScope = `${domainOf(v.category)}.partners.view`;
    if (!can(admin, neededScope)) {
      return NextResponse.json({ error: `You don't have access to this.` }, { status: 403 });
    }

    const { data: delRow } = await db.from('vendors').select('deleted_at').eq('id', v.id).maybeSingle();
    const deletedAt: string | null = (delRow as any)?.deleted_at ?? null;

    const [auth, ordersRes, payoutsRes, banksRes, storeRes] = await Promise.all([
      authInfo(db, v.user_id),
      db
        .from('orders')
        .select('id, order_type, status, total_kobo, payout_kobo, metadata, created_at')
        .eq('vendor_id', v.id)
        .order('created_at', { ascending: false }),
      db
        .from('vendor_payouts')
        .select('id, amount_kobo, status, reference, bank_account_id, created_at')
        .eq('vendor_id', v.id)
        .order('created_at', { ascending: false }),
      db
        .from('vendor_bank_accounts')
        .select('id, bank_name, account_name, account_number, is_default')
        .eq('vendor_id', v.id)
        .order('is_default', { ascending: false }),
      v.category === 'echop'
        ? db
            .from('stores')
            .select('id, name, description, address, hours, status, logo_url, cover_url, cuisines, price_level, rejection_reason, submitted_at, reviewed_at')
            .eq('vendor_id', v.id)
            .is('deleted_at', null)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const orders = (ordersRes.data ?? []) as any[];
    const payouts = (payoutsRes.data ?? []) as any[];
    const banks = (banksRes.data ?? []) as any[];
    const store = (storeRes as any).data ?? null;

    let products: any[] = [];
    if (store) {
      const { data: p } = await db
        .from('products')
        .select('id, name, category, price_kobo, in_stock')
        .eq('store_id', store.id)
        .order('name');
      products = p ?? [];
    }

    // Customers who added this restaurant to their favourites (Thrud "Following").
    let followers = 0;
    if (store) {
      const { count } = await db.from('store_favorites').select('store_id', { count: 'exact', head: true }).eq('store_id', store.id);
      followers = count ?? 0;
    }

    // Home stats, bucketed the way the partner app does it.
    const stats = { total: orders.length, new: 0, active: 0, delivered: 0, cancelled: 0 };
    for (const o of orders) {
      const st = toStage(o.status);
      if (st === 'new') stats.new++;
      else if (st === 'delivered') stats.delivered++;
      else if (st === 'cancelled') stats.cancelled++;
      else stats.active++;
    }

    const bankById = new Map(banks.map((b) => [b.id, b]));

    return NextResponse.json({
      partner: {
        id: v.id,
        user_id: v.user_id,
        deleted_at: deletedAt,
        name: v.business_name,
        type: v.category,
        kind_label: partnerLabel(v.category),
        status: v.status,
        is_active: v.status === 'active',
        open_now: !!v.accepting_orders,
        owner_name: auth.name,
        login_email: auth.email,
        email: v.business_email || null,
        phone: v.business_phone || null,
        address: v.address || null,
        state: v.state || null,
        lga: v.lga || null,
        logo_url: v.logo_url,
        rejection_reason: v.rejection_reason,
        approved_at: v.approved_at,
        created_at: v.created_at,
      },
      stats,
      earnings: computeEarnings(orders, payouts),
      orders: orders.slice(0, 20).map((o) => ({
        id: o.id,
        ref: o.metadata?.ref ?? null,
        status: o.status,
        stage: toStage(o.status),
        total_kobo: Number(o.total_kobo ?? 0),
        created_at: o.created_at,
      })),
      payouts: payouts.map((p) => {
        const b = bankById.get(p.bank_account_id);
        return {
          id: p.id,
          reference: p.reference,
          amount_kobo: Number(p.amount_kobo ?? 0),
          status: p.status,
          created_at: p.created_at,
          bank: b ? `${b.bank_name} · ${b.account_number}` : null,
        };
      }),
      bank_accounts: banks.map((b) => ({
        id: b.id,
        bank_name: b.bank_name,
        account_name: b.account_name,
        account_number: b.account_number,
        is_default: !!b.is_default,
      })),
      store: store
        ? {
            id: store.id,
            name: store.name,
            description: store.description,
            address: store.address,
            hours: store.hours,
            status: store.status,
            logo_url: store.logo_url,
            cover_url: store.cover_url ?? null,
            cuisines: store.cuisines ?? [],
            price_level: store.price_level ?? null,
            rejection_reason: store.rejection_reason ?? null,
            submitted_at: store.submitted_at ?? null,
            reviewed_at: store.reviewed_at ?? null,
            followers,
          }
        : null,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        category: (p.category ?? '').trim() || 'Uncategorised',
        price_kobo: Number(p.price_kobo ?? 0),
        in_stock: !!p.in_stock,
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

// is_active → vendors.status ('active' / 'suspended')
// open_now  → vendors.accepting_orders
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { vendor: v } = await loadVendor(db, id);
    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });

    const neededScope = `${domainOf(v.category)}.partners.edit`;
    if (!can(admin, neededScope)) {
      return NextResponse.json({ error: `You don't have access to this.` }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const update: Record<string, any> = {};

    if (body.is_active !== undefined) {
      if (v.status !== 'active' && v.status !== 'suspended') {
        return NextResponse.json(
          { error: 'Only approved partners can be suspended or reactivated.' },
          { status: 400 },
        );
      }
      update.status = body.is_active ? 'active' : 'suspended';
      if (!body.is_active) update.accepting_orders = false;
    }
    if (body.open_now !== undefined) update.accepting_orders = !!body.open_now;

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    const { error } = await db.from('vendors').update(update).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin,
      action:
        update.status === 'suspended'
          ? 'partner.suspend'
          : update.status === 'active'
            ? 'partner.reactivate'
            : 'partner.update',
      targetType: 'vendor',
      targetId: id,
      meta: { ...update, business_name: v.business_name, category: v.category },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner patch]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

// Deletes the partner's business record. Their login stays; if they sign in
// again the app treats them as a new applicant. Prefer Suspend for live partners.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { vendor: v } = await loadVendor(db, id);
    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });

    const neededScope = `${domainOf(v.category)}.partners.delete`;
    if (!can(admin, neededScope)) {
      return NextResponse.json({ error: `You don't have access to this.` }, { status: 403 });
    }

    // Soft delete: the partner is kept (marked deleted + suspended) so they can be restored.
    // Hemera Business shows them "Account suspended". They appear under the Deleted tab.
    const { error } = await db
      .from('vendors')
      .update({ deleted_at: new Date().toISOString(), status: 'suspended', accepting_orders: false })
      .eq('id', id);
    if (error) {
      return NextResponse.json(
        {
          error: /deleted_at/.test(error.message)
            ? 'Run the latest database update (hemera_partner_privacy_reviews.sql) first.'
            : `Could not delete: ${error.message}`,
        },
        { status: 500 },
      );
    }

    await writeAudit({
      admin,
      action: 'partner.delete',
      targetType: 'vendor',
      targetId: id,
      meta: { business_name: v.business_name, category: v.category },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
