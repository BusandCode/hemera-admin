import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'support.notifications.view');

    const db = adminClient();

    const { data, error } = await db
      .from('notification_campaigns')
      .select(
        'id, title, body, category, audience, status, recipient_count, push_sent, created_at, sent_at, created_by',
      )
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const creatorIds = Array.from(
      new Set((data ?? []).map((r: any) => r.created_by).filter(Boolean)),
    );

    const creatorMap = new Map<string, string>();
    if (creatorIds.length > 0) {
      const { data: creators } = await db
        .from('admins')
        .select('id, full_name')
        .in('id', creatorIds);
      for (const c of (creators ?? []) as any[]) creatorMap.set(c.id, c.full_name);
    }

    const rows = (data ?? []).map((r: any) => ({
      ...r,
      created_by_name: r.created_by ? creatorMap.get(r.created_by) ?? null : null,
    }));

    return NextResponse.json({ rows, total: rows.length });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[campaigns list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'support.notifications.send');

    const payload = await request.json();
    const title = String(payload?.title ?? '').trim();
    const body = String(payload?.body ?? '').trim();
    const category = String(payload?.category ?? 'promotion');
    const audience = payload?.audience ?? { scope: 'all' };
    const push = !!payload?.push;

    if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    if (!body) return NextResponse.json({ error: 'Body is required' }, { status: 400 });

    const db = adminClient();

    // 1. Create the campaign row (draft)
    const { data: campaign, error: campaignError } = await db
      .from('notification_campaigns')
      .insert({
        title,
        body,
        category,
        audience,
        status: 'sending',
        created_by: admin!.id,
      })
      .select()
      .single();

    if (campaignError || !campaign) {
      return NextResponse.json(
        { error: campaignError?.message ?? 'Failed to create campaign' },
        { status: 500 },
      );
    }

    // 2. Determine recipients
    let recipients: string[] = [];
    if (audience?.scope === 'all') {
      const { data: profiles } = await db.from('profiles').select('id');
      recipients = (profiles ?? []).map((p: any) => p.id);
    } else if (audience?.state) {
      // Users with a default address in that state
      let q = db.from('addresses').select('user_id').eq('is_default', true).eq('state', audience.state);
      if (audience.lga) q = q.eq('lga', audience.lga);
      const { data: addrs } = await q;
      recipients = Array.from(new Set((addrs ?? []).map((a: any) => a.user_id)));
    }

    // 3. Fan out notifications in chunks of 100
    const CHUNK = 100;
    for (let i = 0; i < recipients.length; i += CHUNK) {
      const slice = recipients.slice(i, i + CHUNK);
      const rows = slice.map((uid) => ({
        user_id: uid,
        category,
        title,
        body,
        data: { campaign_id: campaign.id },
      }));
      const { error: insertError } = await db.from('notifications').insert(rows);
      if (insertError) {
        await db
          .from('notification_campaigns')
          .update({ status: 'failed' })
          .eq('id', campaign.id);
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }
    }

    // 4. Finalise
    await db
      .from('notification_campaigns')
      .update({
        status: 'sent',
        sent_by: admin!.id,
        sent_at: new Date().toISOString(),
        recipient_count: recipients.length,
        push_sent: push,
      })
      .eq('id', campaign.id);

    await writeAudit({
      admin: admin!,
      action: 'campaign.send',
      targetType: 'notification_campaign',
      targetId: campaign.id,
      meta: { title, audience, recipients: recipients.length },
      request,
    });

    return NextResponse.json({
      ok: true,
      campaign_id: campaign.id,
      recipients: recipients.length,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[campaign send]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
