import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { hasScope } from '@/lib/admin/vendors';

// A partner whose business record was erased by the old Delete button can't be restored
// (the record is gone). This lets that login register a business again in Hemera Business.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });
    if (!hasScope(admin, 'food') && !hasScope(admin, 'ewash') && !hasScope(admin, 'vendors')) {
      return NextResponse.json({ error: 'Missing scope' }, { status: 403 });
    }

    const { userId } = await params;
    const db = adminClient();
    const { data: row } = await db
      .from('hemera_removed_partners')
      .select('user_id, email, business_name')
      .eq('user_id', userId)
      .maybeSingle();
    if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const { error } = await db.from('hemera_removed_partners').delete().eq('user_id', userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin,
      action: 'partner.allow_register_again',
      targetType: 'vendor',
      targetId: userId,
      meta: { email: (row as any).email, business_name: (row as any).business_name },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[removed partner]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
