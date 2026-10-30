import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.promotions.view');

    const db = adminClient();
    const { data, error } = await db
      .from('promo_codes')
      .select('code, percent, label, is_active, max_uses, used_count, expires_at, created_at')
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ rows: data ?? [], total: (data ?? []).length });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[promos list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.promotions.manage');

    const body = await request.json();
    const code = String(body?.code ?? '').trim().toUpperCase();
    const percent = Number(body?.percent ?? 0);
    const label = String(body?.label ?? '').trim();
    const is_active = body?.is_active !== false;
    const max_uses = body?.max_uses == null ? null : Number(body.max_uses);
    const expires_at = body?.expires_at ?? null;

    if (!code) return NextResponse.json({ error: 'Code is required' }, { status: 400 });
    if (percent < 1 || percent > 100) {
      return NextResponse.json({ error: 'Percent must be between 1 and 100' }, { status: 400 });
    }

    const db = adminClient();

    const { data, error } = await db
      .from('promo_codes')
      .insert({ code, percent, label, is_active, max_uses, expires_at, created_by: admin!.id })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'promo.create',
      targetType: 'promo_code',
      targetId: code,
      meta: { percent, label },
      request,
    });

    return NextResponse.json({ ok: true, promo: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[promo create]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
