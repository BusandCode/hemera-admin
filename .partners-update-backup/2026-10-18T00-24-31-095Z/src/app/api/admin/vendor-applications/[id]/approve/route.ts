import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'vendors');

    const { id } = await params;
    const db = adminClient();

    const { data, error } = await db.rpc('admin_approve_vendor_application', {
      p_application_id: id,
      p_admin_id: admin!.id,
    });

    if (error) {
      const msg = error.message ?? '';
      if (msg.includes('application_not_found')) {
        return NextResponse.json({ error: 'Application not found' }, { status: 404 });
      }
      if (msg.includes('application_not_in_review')) {
        return NextResponse.json({ error: 'Application is not under review' }, { status: 400 });
      }
      if (msg.includes('already_approved')) {
        return NextResponse.json({ error: 'Application is already approved' }, { status: 400 });
      }
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    await writeAudit({
      admin: admin!,
      action: 'vendor_application.approve',
      targetType: 'vendor_application',
      targetId: id,
      meta: (data ?? {}) as Record<string, unknown>,
      request,
    });

    return NextResponse.json({ ok: true, ...(data as object) });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application approve]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
