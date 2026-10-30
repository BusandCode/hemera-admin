import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

// Approve = the money has been sent to the customer's bank. The request becomes "paid".
// (The customer's wallet already went down when they asked.)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'finance.customer_withdrawals.approve');
    const { id } = await params;

    const { data, error } = await adminClient().rpc('hemera_admin_settle_withdrawal', {
      p_id: id,
      p_action: 'approve',
      p_admin: admin!.id,
      p_reason: null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!(data as any)?.ok) return NextResponse.json({ error: (data as any)?.error ?? 'Could not approve.' }, { status: 400 });

    await writeAudit({
      admin: admin!,
      action: 'withdrawal.approve',
      targetType: 'withdrawal',
      targetId: id,
      meta: { from: 'pending', to: 'paid' },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[withdrawal approve]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
