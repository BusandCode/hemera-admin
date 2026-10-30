import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'support.chat.view');

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('search') ?? '').trim();

    const db = adminClient();

    const { data: messages, error } = await db
      .from('support_messages')
      .select('id, user_id, sender, body, agent_name, created_at')
      .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const byUser = new Map<
      string,
      {
        user_id: string;
        last_message: string | null;
        last_message_at: string | null;
        last_sender: string | null;
        message_count: number;
        awaiting_reply: boolean;
      }
    >();

    for (const m of (messages ?? []) as any[]) {
      const cur = byUser.get(m.user_id) ?? {
        user_id: m.user_id,
        last_message: null,
        last_message_at: null,
        last_sender: null,
        message_count: 0,
        awaiting_reply: false,
      };
      cur.message_count++;
      cur.last_message = m.body;
      cur.last_message_at = m.created_at;
      cur.last_sender = m.sender;
      cur.awaiting_reply = m.sender === 'user';
      byUser.set(m.user_id, cur);
    }

    const userIds = Array.from(byUser.keys());

    if (userIds.length === 0) {
      return NextResponse.json({ rows: [], total: 0, awaiting_count: 0 });
    }

    const [{ data: profiles }, { data: vendors }, authResult] = await Promise.all([
      db.from('profiles').select('id, full_name').in('id', userIds),
      db.from('vendors').select('user_id, business_name').in('user_id', userIds),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);

    const profileMap = new Map<string, string | null>(
      (profiles ?? []).map((p: any) => [p.id, p.full_name ?? null]),
    );
    const vendorMap = new Map<string, string | null>(
      (vendors ?? []).map((v: any) => [v.user_id, v.business_name ?? null]),
    );
    const authList: any[] = (authResult as any)?.data?.users ?? [];
    const authMap = new Map<string, string | null>();
    for (const u of authList) authMap.set(u.id, u.email ?? null);

    let rows = Array.from(byUser.values()).map((c) => ({
      ...c,
      user_name: vendorMap.get(c.user_id) ?? profileMap.get(c.user_id) ?? null,
      user_email: authMap.get(c.user_id) ?? null,
      is_vendor: vendorMap.get(c.user_id) !== null && vendorMap.get(c.user_id) !== undefined,
    }));

    if (search) {
      const lc = search.toLowerCase();
      rows = rows.filter(
        (r) =>
          (r.user_name ?? '').toLowerCase().includes(lc) ||
          (r.user_email ?? '').toLowerCase().includes(lc) ||
          (r.last_message ?? '').toLowerCase().includes(lc),
      );
    }

    rows.sort(
      (a, b) =>
        new Date(b.last_message_at ?? 0).getTime() -
        new Date(a.last_message_at ?? 0).getTime(),
    );

    const awaiting_count = rows.filter((r) => r.awaiting_reply).length;

    return NextResponse.json({
      rows,
      total: rows.length,
      awaiting_count,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[support list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
