import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';

// Moves a partner payout request along: pending → processing → paid, or → failed.
// "failed" releases the amount back to the partner's available balance
// (the partner app only holds back pending/processing and paid payouts).
const ALLOWED: Record<string, string[]> = {
  pending: ['processing', 'paid', 'failed'],
  processing: ['paid', 'failed'],
  paid: [],
  failed: [],
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; payoutId: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'finance.partner_withdrawals.approve')) {
      return NextResponse.json({ error: 'Missing scope: finance' }, { status: 403 });
    }

    const { id, payoutId } = await params;
    const body = await request.json().catch(() => ({}));
    const next = String(body?.status ?? '');

    const db = adminClient();
    const { data: payout, error: fetchError } = await db
      .from('vendor_payouts')
      .select('id, vendor_id, status, amount_kobo, reference')
      .eq('id', payoutId)
      .eq('vendor_id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!payout) return NextResponse.json({ error: 'Payout not found' }, { status: 404 });

    const current = String(payout.status ?? '').toLowerCase();
    if (!(ALLOWED[current] ?? []).includes(next)) {
      return NextResponse.json(
        { error: `Cannot change a ${current} payout to ${next || 'nothing'}.` },
        { status: 400 },
      );
    }

    const { data: updated, error } = await db
      .from('vendor_payouts')
      .update(next === 'paid' ? { status: next, paid_at: new Date().toISOString() } : { status: next })
      .eq('id', payoutId)
      .eq('status', payout.status) // nobody else changed it meanwhile
      .select('id')
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) {
      return NextResponse.json({ error: 'This payout was just changed. Refresh.' }, { status: 409 });
    }

    await writeAudit({
      admin: admin!,
      action: `partner_payout.${next}`,
      targetType: 'vendor_payout',
      targetId: payoutId,
      meta: {
        vendor_id: id,
        reference: payout.reference,
        amount_kobo: Number(payout.amount_kobo ?? 0),
        from: current,
        to: next,
      },
      request,
    });

    return NextResponse.json({ ok: true, status: next });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner payout update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
