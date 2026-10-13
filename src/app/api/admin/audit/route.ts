import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(200, Math.max(10, Number(searchParams.get('pageSize') ?? '50')));
    const search = (searchParams.get('search') ?? '').trim();
    const action = (searchParams.get('action') ?? '').trim();
    const targetType = (searchParams.get('targetType') ?? '').trim();

    const db = adminClient();

    let query = db
      .from('admin_audit_log')
      .select(
        'id, admin_id, admin_email, action, target_type, target_id, meta, ip, user_agent, created_at',
        { count: 'exact' },
      );

    if (action) query = query.eq('action', action);
    if (targetType) query = query.eq('target_type', targetType);

    if (search) {
      const term = `%${search}%`;
      query = query.or(`admin_email.ilike.${term},action.ilike.${term},target_id.ilike.${term}`);
    }

    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Distinct actions for the filter dropdown
    const { data: actionsRaw } = await db
      .from('admin_audit_log')
      .select('action')
      .order('action');
    const actions = Array.from(new Set((actionsRaw ?? []).map((r: any) => r.action)));

    return NextResponse.json({
      rows: data ?? [],
      total: count ?? (data ?? []).length,
      actions,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[audit list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
