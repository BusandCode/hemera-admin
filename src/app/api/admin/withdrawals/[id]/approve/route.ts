import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'finance');

    const { id } = await params;
    const db = adminClient();

    const { data: row, error: fetchError } = await db
      .from('withdrawal_requests')
      .select('id, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!row) return NextResponse.json({ error: 'Withdrawal not found' }, { status: 404 });
    if (row.status !== 'pending') {
      return NextResponse.json(
        { error: `Cannot approve: status is "${row.status}"` },
        { status: 400 },
      );
    }

    const { error: updateError } = await db
      .from('withdrawal_requests')
      .update({
        status: 'approved',
        reviewed_by: admin!.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'withdrawal.approve',
      targetType: 'withdrawal',
      targetId: id,
      meta: { from: 'pending', to: 'approved' },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[withdrawal approve]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
