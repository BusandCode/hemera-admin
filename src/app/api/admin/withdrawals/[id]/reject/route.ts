import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

// Reject = nothing is sent; the money goes back into the customer's Hemera wallet.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'finance.customer_withdrawals.approve');
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = String(body?.reason ?? '').trim();
    if (reason.length < 3) {
      return NextResponse.json({ error: 'A rejection reason is required (at least 3 characters).' }, { status: 400 });
    }

    const { data, error } = await adminClient().rpc('hemera_admin_settle_withdrawal', {
      p_id: id,
      p_action: 'reject',
      p_admin: admin!.id,
      p_reason: reason,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!(data as any)?.ok) return NextResponse.json({ error: (data as any)?.error ?? 'Could not reject.' }, { status: 400 });

    await writeAudit({
      admin: admin!,
      action: 'withdrawal.reject',
      targetType: 'withdrawal',
      targetId: id,
      meta: { from: 'pending', to: 'rejected', reason, refunded_to_wallet: true },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[withdrawal reject]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
