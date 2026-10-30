import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can, domainOf } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';

// Brings a deleted partner back: they can sign in to Hemera Business again.
// "Accepting orders" stays off until they (or you) switch it on.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { data: v, error } = await db
      .from('vendors')
      .select('id, business_name, category, deleted_at')
      .eq('id', id)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });

    const neededScope = `${domainOf((v as any).category)}.partners.delete`;
    if (!can(admin, neededScope)) {
      return NextResponse.json({ error: `You don't have permission for this (${neededScope}).` }, { status: 403 });
    }
    if (!(v as any).deleted_at) return NextResponse.json({ ok: true, already: true });

    const { error: upErr } = await db
      .from('vendors')
      .update({ deleted_at: null, status: 'active' })
      .eq('id', id);
    if (upErr) return NextResponse.json({ error: `Could not restore: ${upErr.message}` }, { status: 500 });

    await writeAudit({
      admin,
      action: 'partner.restore',
      targetType: 'vendor',
      targetId: id,
      meta: { business_name: (v as any).business_name, category: (v as any).category },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner restore]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
