import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const db = adminClient();
    const { data, error } = await db
      .from('banks')
      .select('code, name, is_active, sort_order, created_at')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ rows: data ?? [] });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[banks list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const body = await request.json();
    const code = String(body?.code ?? '').trim();
    const name = String(body?.name ?? '').trim();
    const is_active = body?.is_active !== false;
    const sort_order = Number(body?.sort_order ?? 999);

    if (!code) return NextResponse.json({ error: 'Bank code is required' }, { status: 400 });
    if (!name) return NextResponse.json({ error: 'Bank name is required' }, { status: 400 });

    const db = adminClient();
    const { data, error } = await db
      .from('banks')
      .insert({ code, name, is_active, sort_order })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'bank.create',
      targetType: 'bank',
      targetId: code,
      meta: { name, is_active, sort_order },
      request,
    });

    return NextResponse.json({ ok: true, bank: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[bank create]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
