import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'vendors');

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'review'
      | 'approved'
      | 'rejected';
    const type = (searchParams.get('type') ?? 'all') as 'all' | 'echop' | 'ewash';

    const db = adminClient();

    let query = db
      .from('vendor_applications')
      .select(
        'id, type, applicant_name, email, phone, store_name, store_description, address, state, lga, status, rejection_reason, approved_partner_id, reviewed_at, created_at',
        { count: 'exact' },
      );

    if (status !== 'all') query = query.eq('status', status);
    if (type !== 'all') query = query.eq('type', type);

    if (search) {
      const term = `%${search}%`;
      query = query.or(`store_name.ilike.${term},applicant_name.ilike.${term},email.ilike.${term}`);
    }

    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const { data: counts } = await db.from('vendor_applications').select('status');
    const totals = { review: 0, approved: 0, rejected: 0 };
    for (const row of (counts ?? []) as any[]) {
      if (row.status in totals) totals[row.status as keyof typeof totals]++;
    }

    return NextResponse.json({
      rows: data ?? [],
      total: count ?? (data ?? []).length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor applications list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
