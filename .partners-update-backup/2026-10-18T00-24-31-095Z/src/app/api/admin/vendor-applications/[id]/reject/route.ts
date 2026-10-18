import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'vendors');

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = String(body?.reason ?? '').trim();

    if (reason.length < 3) {
      return NextResponse.json(
        { error: 'A rejection reason is required (at least 3 characters).' },
        { status: 400 },
      );
    }

    const db = adminClient();

    const { data: app, error: fetchError } = await db
      .from('vendor_applications')
      .select('id, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    if (app.status !== 'review') {
      return NextResponse.json(
        { error: `Cannot reject: status is "${app.status}"` },
        { status: 400 },
      );
    }

    const { error: updateError } = await db
      .from('vendor_applications')
      .update({
        status: 'rejected',
        rejection_reason: reason,
        reviewed_by: admin!.id,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'vendor_application.reject',
      targetType: 'vendor_application',
      targetId: id,
      meta: { reason },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application reject]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
