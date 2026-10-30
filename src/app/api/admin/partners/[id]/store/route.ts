import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';

// Review an E-Chop partner's store.
//   approve  : pending | rejected | suspended → approved
//   reject   : pending | approved            → rejected (reason required)
//   suspend  : approved                      → suspended
// The database stamps reviewed_at, logs the change (store_status_log) and notifies the partner.
const FROM: Record<string, string[]> = {
  approve: ['pending', 'rejected', 'suspended'],
  reject: ['pending', 'approved'],
  suspend: ['approved'],
};
const TO: Record<string, string> = { approve: 'approved', reject: 'rejected', suspend: 'suspended' };

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'echop.stores.approve')) {
      return NextResponse.json({ error: 'You don\'t have permission to review stores (echop.stores.approve).' }, { status: 403 });
    }

    const { id: vendorId } = await params;
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action ?? '');
    const reason = String(body?.reason ?? '').trim();

    if (!TO[action]) {
      return NextResponse.json({ error: 'action must be approve, reject or suspend' }, { status: 400 });
    }
    if (action === 'reject' && reason.length < 3) {
      return NextResponse.json({ error: 'Give the partner a reason (at least 3 characters).' }, { status: 400 });
    }

    const db = adminClient();
    const { data: store, error: fetchError } = await db
      .from('stores')
      .select('id, name, status, vendor_id')
      .eq('vendor_id', vendorId)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 });
    if (!store) return NextResponse.json({ error: 'This partner has no store.' }, { status: 404 });
    if (!FROM[action].includes(store.status)) {
      return NextResponse.json(
        { error: `Can't ${action} a store that is ${store.status}.` },
        { status: 409 },
      );
    }

    const update: Record<string, any> = { status: TO[action] };
    if (action === 'reject') update.rejection_reason = reason;
    if (action === 'approve') update.rejection_reason = null;

    const { data: updated, error } = await db
      .from('stores')
      .update(update)
      .eq('id', store.id)
      .eq('status', store.status) // nobody changed it meanwhile
      .select('id, status')
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!updated) {
      return NextResponse.json({ error: 'The store just changed. Refresh and try again.' }, { status: 409 });
    }

    await writeAudit({
      admin: admin!,
      action: `store.${action}`,
      targetType: 'store',
      targetId: store.id,
      meta: { vendor_id: vendorId, store_name: store.name, from: store.status, to: TO[action], reason: reason || null },
      request,
    });

    return NextResponse.json({ ok: true, status: TO[action] });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[store review]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
