import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'finance.customer_withdrawals.view');

    const { id } = await params;
    const db = adminClient();

    const { data: row, error } = await db
      .from('withdrawal_requests')
      .select(
        'id, user_id, bank_account_id, amount_kobo, fee_kobo, status, tx_ref, flw_transfer_id, reviewed_by, reviewed_at, rejection_reason, created_at',
      )
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!row) return NextResponse.json({ error: 'Withdrawal not found' }, { status: 404 });

    const [profileResult, authResult, bankResult] = await Promise.all([
      db.from('profiles').select('full_name').eq('id', row.user_id).maybeSingle(),
      db.auth.admin.getUserById(row.user_id),
      db
        .from('bank_accounts')
        .select('bank_name, account_name, account_number')
        .eq('id', row.bank_account_id)
        .maybeSingle(),
    ]);

    const amount = Number(row.amount_kobo ?? 0);
    const fee = Number(row.fee_kobo ?? 0);

    return NextResponse.json({
      withdrawal: {
        id: row.id,
        user_id: row.user_id,
        user_name: profileResult.data?.full_name ?? null,
        user_email: (authResult as any)?.data?.user?.email ?? null,
        bank_name: bankResult.data?.bank_name ?? null,
        account_name: bankResult.data?.account_name ?? null,
        account_number: bankResult.data?.account_number ?? null,
        amount_kobo: amount,
        fee_kobo: fee,
        net_kobo: amount - fee,
        status: row.status,
        tx_ref: row.tx_ref,
        flw_transfer_id: row.flw_transfer_id,
        reviewed_by: row.reviewed_by,
        reviewed_at: row.reviewed_at,
        rejection_reason: row.rejection_reason,
        created_at: row.created_at,
      },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[withdrawal detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
