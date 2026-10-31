import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can, domainOf } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { canReview, partnerLabel } from '@/lib/admin/vendors';

// Approve = vendors.status 'pending' or 'rejected' → 'active'.
// The partner's documents must all be verified first, unless { skip_documents: true }
// ("Approve without documents", the admin saw a warning). Database triggers on `vendors` then send the
// in-app notification and the approval email (vendor-lifecycle-email).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { data: v, error: fetchError } = await db
      .from('vendors')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!v) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

    if (!can(admin, `${domainOf(v.category)}.partners.approve`)) {
      return NextResponse.json({ error: 'Missing scope: vendors' }, { status: 403 });
    }
    if (v.status !== 'pending' && v.status !== 'rejected') {
      return NextResponse.json(
        { error: v.status === 'active' ? 'This partner is already approved.' : `This partner is ${v.status}. Use Reactivate on the partner page.` },
        { status: 409 },
      );
    }
    if ((v as any).deleted_at) {
      return NextResponse.json({ error: 'This partner was deleted. Restore them first.' }, { status: 409 });
    }

    const body = (await request.json().catch(() => ({}))) as { skip_documents?: boolean };
    const verified = (v as any).verification_status === 'approved';
    const skip = !verified && body?.skip_documents === true;
    if (!verified && !skip) {
      return NextResponse.json(
        { error: "This partner's documents are not all verified yet.", code: 'not_verified' },
        { status: 409 },
      );
    }

    const update: Record<string, any> = {
      status: 'active',
      approved_at: new Date().toISOString(),
      rejection_reason: null,
    };
    if (skip) {
      update.verification_waived = true;
      update.verification_status = 'approved';
      update.verification_note = null;
    }

    const { data: updated, error } = await db
      .from('vendors')
      .update(update)
      .eq('id', id)
      .eq('status', v.status) // no double approval if two admins click at once
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: /verification_waived/.test(error.message)
            ? 'Run the latest database update (hemera_document_review.sql) first.'
            : error.message.replace(/^[a-z_]+:\s*/, '') },
        { status: /not_verified/.test(error.message) ? 409 : 500 },
      );
    }
    if (!updated) {
      return NextResponse.json({ error: 'This application was already reviewed.' }, { status: 409 });
    }

    await writeAudit({
      admin,
      action: skip ? 'partner.approve_without_documents' : v.status === 'rejected' ? 'partner.approve_after_reject' : 'partner.approve',
      targetType: 'vendor',
      targetId: id,
      meta: { business_name: v.business_name, category: v.category, kind: partnerLabel(v.category), from: v.status, without_documents: skip || undefined },
      request,
    });

    return NextResponse.json({ ok: true, partner_id: id });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application approve]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
