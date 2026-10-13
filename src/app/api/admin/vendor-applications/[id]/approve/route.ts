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
    const db = adminClient();

    const { data: app, error: fetchError } = await db
      .from('vendor_applications')
      .select(
        'id, type, store_name, store_description, address, state, lga, status, approved_partner_id',
      )
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    if (app.status !== 'review') {
      return NextResponse.json(
        { error: `Cannot approve: status is "${app.status}"` },
        { status: 400 },
      );
    }
    if (app.approved_partner_id) {
      return NextResponse.json(
        { error: 'This application is already linked to a partner.' },
        { status: 400 },
      );
    }

    // Create the partner row
    const partnerId = `vendor-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const { error: partnerError } = await db.from('partners').insert({
      id: partnerId,
      name: app.store_name,
      tagline: app.store_description ?? '',
      cuisine: app.type === 'echop' ? 'Food' : 'Laundry',
      address: app.address ?? '',
      state: app.state,
      lga: app.lga,
      type: app.type,
      rating: 0,
      eta_minutes: 30,
      open_now: true,
      review_count: 0,
      sort_order: 999,
    });

    if (partnerError) {
      return NextResponse.json({ error: partnerError.message }, { status: 500 });
    }

    // Update the application
    const { error: updateError } = await db
      .from('vendor_applications')
      .update({
        status: 'approved',
        reviewed_by: admin!.id,
        reviewed_at: new Date().toISOString(),
        approved_partner_id: partnerId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (updateError) {
      // Roll back the partner row
      await db.from('partners').delete().eq('id', partnerId);
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    await writeAudit({
      admin: admin!,
      action: 'vendor_application.approve',
      targetType: 'vendor_application',
      targetId: id,
      meta: { partner_id: partnerId, store_name: app.store_name, type: app.type },
      request,
    });

    return NextResponse.json({ ok: true, partner_id: partnerId });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application approve]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
