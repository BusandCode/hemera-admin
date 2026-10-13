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
      .select('email')
      .eq('id', id)
      .maybeSingle();

    if (!row) return NextResponse.json({ error: 'Admin not found' }, { status: 404 });

    const { error } = await db.auth.resetPasswordForEmail(row.email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/login`,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'admin.reset_password',
      targetType: 'admin',
      targetId: id,
      meta: { email: row.email },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admin reset password]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
