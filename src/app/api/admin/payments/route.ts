import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

type TxnRow = {
  id: string;
  user_id: string;
  tx_ref: string | null;
  title: string | null;
  amount_kobo: number | string | null;
  status: string;
  purpose: string | null;
  created_at: string;
  paid_at: string | null;
  bank_name: string | null;
  account_number: string | null;
};

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    // Only superadmin or finance-scoped admins
    requirePermission(admin, 'finance.payments.view');

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'success'
      | 'pending'
      | 'failed';
    const purpose = (searchParams.get('purpose') ?? 'all') as
      | 'all'
      | 'funding'
      | 'echop'
      | 'ewash'
      | 'subscription'
      | 'eplan';

    const db = adminClient();

    let query = db
      .from('wallet_transactions')
      .select(
        'id, user_id, tx_ref, title, amount_kobo, status, purpose, created_at, paid_at, bank_name, account_number',
        { count: 'exact' },
      );

    if (status !== 'all') query = query.eq('status', status);
    if (purpose !== 'all') query = query.eq('purpose', purpose);
    if (search) {
      const term = `%${search}%`;
      query = query.or(`tx_ref.ilike.${term},title.ilike.${term}`);
    }

    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data: txns, error: txnError, count } = await query;
    if (txnError) {
      return NextResponse.json({ error: txnError.message }, { status: 500 });
    }

    const rows = (txns ?? []) as TxnRow[];
    const userIds = Array.from(new Set(rows.map((r) => r.user_id)));

    const [{ data: profiles }, authResult, { data: totalsData }] = await Promise.all([
      userIds.length
        ? db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      db
        .from('wallet_transactions')
        .select('status, amount_kobo')
        .in('status', ['success', 'pending', 'failed']),
    ]);

    const profileMap = new Map<string, string | null>(
      (profiles ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );

    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) authMap.set(u.id, u.email ?? null);

    const enriched = rows.map((r) => ({
      id: r.id,
      tx_ref: r.tx_ref,
      title: r.title,
      amount_kobo: Number(r.amount_kobo ?? 0),
      status: r.status,
      purpose: r.purpose,
      user_id: r.user_id,
      user_name: profileMap.get(r.user_id) ?? null,
      user_email: authMap.get(r.user_id) ?? null,
      created_at: r.created_at,
      paid_at: r.paid_at,
      bank_name: r.bank_name,
      account_number: r.account_number,
    }));

    // Aggregate totals across the whole table (not just the current page)
    const totals = { success_kobo: 0, pending_kobo: 0, failed_kobo: 0 };
    for (const row of (totalsData ?? []) as any[]) {
      const amount = Number(row.amount_kobo ?? 0);
      if (row.status === 'success') totals.success_kobo += amount;
      else if (row.status === 'pending') totals.pending_kobo += amount;
      else if (row.status === 'failed') totals.failed_kobo += amount;
    }

    return NextResponse.json({
      rows: enriched,
      total: count ?? enriched.length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[payments list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
