import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'finance.payments.view');

    const { id } = await params;
    const db = adminClient();

    const { data: txn, error } = await db
      .from('wallet_transactions')
      .select(
        'id, user_id, tx_ref, title, amount_kobo, status, purpose, created_at, paid_at, bank_name, account_number, flw_ref, provider_tx_id, idempotency_key, currency, expires_at, account_flw_ref',
      )
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!txn) return NextResponse.json({ error: 'Payment not found' }, { status: 404 });

    const [profileResult, authResult] = await Promise.all([
      db.from('profiles').select('full_name').eq('id', txn.user_id).maybeSingle(),
      db.auth.admin.getUserById(txn.user_id),
    ]);

    return NextResponse.json({
      payment: {
        id: txn.id,
        tx_ref: txn.tx_ref,
        title: txn.title,
        amount_kobo: Number(txn.amount_kobo ?? 0),
        status: txn.status,
        purpose: txn.purpose,
        user_id: txn.user_id,
        user_name: profileResult.data?.full_name ?? null,
        user_email: (authResult as any)?.data?.user?.email ?? null,
        created_at: txn.created_at,
        paid_at: txn.paid_at,
        bank_name: txn.bank_name,
        account_number: txn.account_number,
        flw_ref: txn.flw_ref,
        provider_tx_id: txn.provider_tx_id,
        idempotency_key: txn.idempotency_key,
        currency: txn.currency,
        expires_at: txn.expires_at,
        account_flw_ref: txn.account_flw_ref,
      },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[payment detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
