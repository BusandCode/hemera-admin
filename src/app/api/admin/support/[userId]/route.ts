import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'support.chat.view');

    const { userId } = await params;
    const db = adminClient();

    const [
      { data: profile },
      { data: vendor },
      authResult,
      { data: messages, error },
    ] = await Promise.all([
      db.from('profiles').select('full_name, phone').eq('id', userId).maybeSingle(),
      db.from('vendors').select('business_name').eq('user_id', userId).maybeSingle(),
      db.auth.admin.getUserById(userId),
      db
        .from('support_messages')
        .select('id, user_id, sender, body, image_path, agent_name, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
    ]);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({
      user: {
        id: userId,
        full_name: vendor?.business_name ?? profile?.full_name ?? null,
        email: (authResult as any)?.data?.user?.email ?? null,
        phone: profile?.phone ?? null,
        is_vendor: !!vendor,
      },
      messages: messages ?? [],
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[support conversation]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'support.chat.reply');

    const { userId } = await params;
    const body = await request.json().catch(() => ({}));
    const text = String(body?.body ?? '').trim();

    if (text.length === 0) {
      return NextResponse.json({ error: 'Message is empty' }, { status: 400 });
    }
    if (text.length > 2000) {
      return NextResponse.json({ error: 'Message is too long (max 2000 chars)' }, { status: 400 });
    }

    const db = adminClient();

    const { data, error } = await db
      .from('support_messages')
      .insert({
        user_id: userId,
        sender: 'agent',
        body: text,
        agent_name: 'Ada',
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'support.reply',
      targetType: 'support_message',
      targetId: data.id,
      meta: { user_id: userId, length: text.length },
      request,
    });

    return NextResponse.json({ ok: true, message: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[support reply]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
