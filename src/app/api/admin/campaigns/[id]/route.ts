import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'support.notifications.view');

    const { id } = await params;
    const db = adminClient();

    const { data, error } = await db
      .from('notification_campaigns')
      .select(
        'id, title, body, category, audience, status, recipient_count, push_sent, created_at, sent_at, created_by',
      )
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });

    const { data: creator } = data.created_by
      ? await db.from('admins').select('full_name').eq('id', data.created_by).maybeSingle()
      : { data: null };

    return NextResponse.json({
      campaign: { ...data, created_by_name: creator?.full_name ?? null },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[campaign detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
