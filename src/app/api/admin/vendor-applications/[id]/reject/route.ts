import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can, domainOf } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { canReview, partnerLabel } from '@/lib/admin/vendors';

// Reject = vendors.status 'pending' → 'rejected' with a reason.
// The `vendors` trigger adds the "Application not approved" notification.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = String(body?.reason ?? '').trim();
    if (reason.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a reason (at least 3 characters).' },
        { status: 400 },
      );
    }

    const db = adminClient();

    const { data: v, error: fetchError } = await db
      .from('vendors')
      .select('id, business_name, category, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!v) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

    if (!can(admin, `${domainOf(v.category)}.partners.approve`)) {
      return NextResponse.json({ error: 'Missing scope: vendors' }, { status: 403 });
    }
    if (v.status !== 'pending') {
      return NextResponse.json(
        { error: `This application is already ${v.status}.` },
        { status: 409 },
      );
    }

    const { data: updated, error } = await db
      .from('vendors')
      .update({ status: 'rejected', rejection_reason: reason })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) {
      return NextResponse.json({ error: 'This application was already reviewed.' }, { status: 409 });
    }

    await writeAudit({
      admin,
      action: 'partner.reject',
      targetType: 'vendor',
      targetId: id,
      meta: { business_name: v.business_name, category: v.category, kind: partnerLabel(v.category), reason },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application reject]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
