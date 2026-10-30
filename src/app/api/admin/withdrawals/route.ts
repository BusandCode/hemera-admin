import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

type WithdrawalDbRow = {
  id: string;
  user_id: string;
  bank_account_id: string;
  amount_kobo: number | string | null;
  fee_kobo: number | string | null;
  status: string;
  tx_ref: string | null;
  flw_transfer_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
};

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'finance.customer_withdrawals.view');

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') ?? '25')));
    const search = (searchParams.get('search') ?? '').trim();
    const status = (searchParams.get('status') ?? 'all') as
      | 'all'
      | 'pending'
      | 'approved'
      | 'paid'
      | 'rejected';

    const db = adminClient();

    let query = db
      .from('withdrawal_requests')
      .select(
        'id, user_id, bank_account_id, amount_kobo, fee_kobo, status, tx_ref, flw_transfer_id, reviewed_by, reviewed_at, rejection_reason, created_at',
        { count: 'exact' },
      );

    if (status !== 'all') query = query.eq('status', status);
    query = query.order('created_at', { ascending: false });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data: rows, error: qError, count } = await query;
    if (qError) return NextResponse.json({ error: qError.message }, { status: 500 });

    const list = (rows ?? []) as WithdrawalDbRow[];
    const userIds = Array.from(new Set(list.map((r) => r.user_id)));
    const bankIds = Array.from(new Set(list.map((r) => r.bank_account_id)));

    const [profilesResult, authResult, banksResult, totalsResult] = await Promise.all([
      userIds.length
        ? db.from('profiles').select('id, full_name').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      bankIds.length
        ? db
            .from('bank_accounts')
            .select('id, bank_name, account_name, account_number')
            .in('id', bankIds)
        : Promise.resolve({ data: [] as any[] }),
      db.from('withdrawal_requests').select('status, amount_kobo'),
    ]);

    const profileMap = new Map<string, string | null>(
      (profilesResult.data ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );
    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) authMap.set(u.id, u.email ?? null);

    const bankMap = new Map<string, { bank_name: string; account_name: string; account_number: string }>();
    for (const b of (banksResult.data ?? []) as any[]) {
      bankMap.set(b.id, {
        bank_name: b.bank_name,
        account_name: b.account_name,
        account_number: b.account_number,
      });
    }

    let enriched = list.map((r) => {
      const bank = bankMap.get(r.bank_account_id) ?? null;
      const amount = Number(r.amount_kobo ?? 0);
      const fee = Number(r.fee_kobo ?? 0);
      return {
        id: r.id,
        user_id: r.user_id,
        user_name: profileMap.get(r.user_id) ?? null,
        user_email: authMap.get(r.user_id) ?? null,
        bank_name: bank?.bank_name ?? null,
        account_name: bank?.account_name ?? null,
        account_number: bank?.account_number ?? null,
        amount_kobo: amount,
        fee_kobo: fee,
        net_kobo: amount - fee,
        status: r.status,
        tx_ref: r.tx_ref,
        flw_transfer_id: r.flw_transfer_id,
        reviewed_by: r.reviewed_by,
        reviewed_at: r.reviewed_at,
        rejection_reason: r.rejection_reason,
        created_at: r.created_at,
      };
    });

    if (search) {
      const lc = search.toLowerCase();
      enriched = enriched.filter(
        (r) =>
          (r.tx_ref ?? '').toLowerCase().includes(lc) ||
          (r.user_name ?? '').toLowerCase().includes(lc) ||
          (r.user_email ?? '').toLowerCase().includes(lc) ||
          (r.account_number ?? '').toLowerCase().includes(lc),
      );
    }

    // Totals across the whole table
    const totals = {
      pending_count: 0,
      pending_kobo: 0,
      approved_kobo: 0,
      paid_kobo: 0,
      rejected_kobo: 0,
    };
    for (const row of (totalsResult.data ?? []) as any[]) {
      const amt = Number(row.amount_kobo ?? 0);
      if (row.status === 'pending') {
        totals.pending_count++;
        totals.pending_kobo += amt;
      } else if (row.status === 'approved') {
        totals.approved_kobo += amt;
      } else if (row.status === 'paid') {
        totals.paid_kobo += amt;
      } else if (row.status === 'rejected') {
        totals.rejected_kobo += amt;
      }
    }

    return NextResponse.json({
      rows: enriched,
      total: status === 'all' && !search ? count ?? enriched.length : enriched.length,
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[withdrawals list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
