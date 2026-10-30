import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import {
  VENDOR_COLUMNS,
  authInfo,
  canReview,
  toApplication,
  type VendorRow,
} from '@/lib/admin/vendors';

// Partner requests = rows in `vendors`.
// review → status 'pending', approved → 'active' | 'suspended', rejected → 'rejected'.
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'review'
      | 'approved'
      | 'rejected';
    const typeParam = (searchParams.get('type') ?? 'all') as 'all' | 'echop' | 'ewash';

    // Only show the categories this admin manages.
    const allowed = (['echop', 'ewash'] as const).filter((c) => can(admin, `${c}.partners.view`));
    if (allowed.length === 0) {
      return NextResponse.json({ error: 'You don\'t have permission to see partner requests.' }, { status: 403 });
    }
    const types =
      typeParam === 'all' ? [...allowed] : allowed.filter((c) => c === typeParam);
    if (types.length === 0) {
      return NextResponse.json({ error: `Missing scope for ${typeParam}` }, { status: 403 });
    }

    const db = adminClient();

    let query = db
      .from('vendors')
      .select(VENDOR_COLUMNS, { count: 'exact' })
      .in('category', types);

    if (status === 'review') query = query.eq('status', 'pending');
    if (status === 'approved') query = query.in('status', ['active', 'suspended']);
    if (status === 'rejected') query = query.eq('status', 'rejected');

    if (search) {
      const term = `%${search.replace(/[%,()]/g, ' ')}%`;
      query = query.or(
        `business_name.ilike.${term},business_email.ilike.${term},business_phone.ilike.${term}`,
      );
    }

    // Pending first, newest first.
    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    query = query.range(from, from + pageSize - 1);

    const [{ data, error, count }, { data: allStatuses }] = await Promise.all([
      query,
      db.from('vendors').select('status').in('category', types),
    ]);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows = (data ?? []) as VendorRow[];
    const auths = await Promise.all(rows.map((v) => authInfo(db, v.user_id)));

    const totals = { review: 0, approved: 0, rejected: 0 };
    for (const r of (allStatuses ?? []) as { status: string }[]) {
      if (r.status === 'pending') totals.review++;
      else if (r.status === 'rejected') totals.rejected++;
      else totals.approved++;
    }

    return NextResponse.json({
      rows: rows.map((v, i) => toApplication(v, auths[i])),
      total: count ?? rows.length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner requests list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
