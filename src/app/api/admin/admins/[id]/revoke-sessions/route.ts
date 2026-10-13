import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { id } = await params;
    const db = adminClient();

    const { data: row } = await db
      .from('admins')
      .select('user_id, email')
      .eq('id', id)
      .maybeSingle();

    if (!row) return NextResponse.json({ error: 'Admin not found' }, { status: 404 });

    const { error } = await db.auth.admin.signOut(row.user_id, 'global');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'admin.revoke_sessions',
      targetType: 'admin',
      targetId: id,
      meta: { email: row.email },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admin revoke sessions]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
