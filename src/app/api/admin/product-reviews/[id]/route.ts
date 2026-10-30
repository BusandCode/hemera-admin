import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

// Approve or reject a partner's product. The database notifies the partner.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.product_requests.approve');

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const action = String((body as any)?.action ?? '');
    const reason = String((body as any)?.reason ?? '').trim().slice(0, 300);
    if (action !== 'approve' && action !== 'reject') {
      return NextResponse.json({ error: 'action must be approve or reject' }, { status: 400 });
    }
    if (action === 'reject' && !reason) {
      return NextResponse.json({ error: 'Tell the partner why (they see this reason).' }, { status: 400 });
    }

    const db = adminClient();
    const { data: p, error: getErr } = await db
      .from('products')
      .select('id, name, store_id, review_status')
      .eq('id', id)
      .maybeSingle();
    if (getErr) return NextResponse.json({ error: getErr.message }, { status: 500 });
    if (!p) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    const { error } = await db
      .from('products')
      .update(
        action === 'approve'
          ? { review_status: 'approved', review_note: null }
          : { review_status: 'rejected', review_note: reason },
      )
      .eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: action === 'approve' ? 'product.approve' : 'product.reject',
      targetType: 'product',
      targetId: id,
      meta: { name: (p as any).name, store_id: (p as any).store_id, reason: reason || undefined },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product review]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
