import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.promotions.manage');

    const { code } = await params;
    const body = await request.json();

    const update: Record<string, any> = {};
    if (body.percent !== undefined) update.percent = Number(body.percent);
    if (body.label !== undefined) update.label = String(body.label);
    if (body.is_active !== undefined) update.is_active = !!body.is_active;
    if (body.max_uses !== undefined) update.max_uses = body.max_uses == null ? null : Number(body.max_uses);
    if (body.expires_at !== undefined) update.expires_at = body.expires_at ?? null;
    update.updated_at = new Date().toISOString();

    const db = adminClient();
    const { error } = await db.from('promo_codes').update(update).eq('code', code);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'promo.update',
      targetType: 'promo_code',
      targetId: code,
      meta: update,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[promo update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.promotions.manage');

    const { code } = await params;
    const db = adminClient();
    const { error } = await db.from('promo_codes').delete().eq('code', code);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'promo.delete',
      targetType: 'promo_code',
      targetId: code,
      meta: {},
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[promo delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
