import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

// Products partners added or changed, waiting for Hemera's review (and the ones already decided).
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.product_requests.view');

    const { searchParams } = new URL(request.url);
    const raw = searchParams.get('status') ?? 'pending';
    const status = raw === 'approved' || raw === 'rejected' ? raw : 'pending';

    const db = adminClient();
    let query = db
      .from('products')
      .select('id, store_id, name, description, category, price_kobo, image_url, in_stock, eta_minutes, review_status, review_note, reviewed_at, review_submitted_at, created_at')
      .eq('review_status', status);
    query =
      status === 'pending'
        ? query.order('review_submitted_at', { ascending: true, nullsFirst: false })
        : query.order('reviewed_at', { ascending: false, nullsFirst: false });
    const { data, error } = await query.limit(300);
    if (error) {
      const hint = /review_status/.test(error.message)
        ? 'Run the latest database update (hemera_partner_privacy_reviews.sql) first.'
        : error.message;
      return NextResponse.json({ error: hint }, { status: 500 });
    }
    const rows = (data ?? []) as any[];

    const storeIds = [...new Set(rows.map((r) => r.store_id).filter(Boolean))];
    const { data: stores } = storeIds.length
      ? await db.from('stores').select('id, name, vendor_id, status').in('id', storeIds)
      : { data: [] as any[] };
    const storeById = new Map(((stores ?? []) as any[]).map((s) => [s.id, s]));

    const { count: pending } = await db
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('review_status', 'pending');

    return NextResponse.json({
      rows: rows.map((r) => {
        const s = storeById.get(r.store_id);
        return {
          ...r,
          store_name: s?.name ?? null,
          store_status: s?.status ?? null,
          vendor_id: s?.vendor_id ?? null,
        };
      }),
      pending: pending ?? 0,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product reviews]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
