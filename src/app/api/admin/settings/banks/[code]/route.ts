import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { code } = await params;
    const body = await request.json();

    const update: Record<string, any> = {};
    if (body.name !== undefined) update.name = String(body.name).trim();
    if (body.is_active !== undefined) update.is_active = !!body.is_active;
    if (body.sort_order !== undefined) update.sort_order = Number(body.sort_order);

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    const db = adminClient();
    const { error } = await db.from('banks').update(update).eq('code', code);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'bank.update',
      targetType: 'bank',
      targetId: code,
      meta: update,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[bank update]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { code } = await params;
    const db = adminClient();
    const { error } = await db.from('banks').delete().eq('code', code);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'bank.delete',
      targetType: 'bank',
      targetId: code,
      meta: {},
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[bank delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
