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

    const [{ data: current }, { data: history }] = await Promise.all([
      db.from('pricing_settings').select('key, value').order('key'),
      db
        .from('pricing_config_history')
        .select('id, key, value, effective_from, changed_by, note')
        .order('effective_from', { ascending: false })
        .limit(200),
    ]);

    // Fetch admin names for history
    const adminIds = Array.from(
      new Set((history ?? []).map((h: any) => h.changed_by).filter(Boolean)),
    );
    const adminMap = new Map<string, string>();
    if (adminIds.length > 0) {
      const { data: admins } = await db
        .from('admins')
        .select('id, full_name')
        .in('id', adminIds);
      for (const a of (admins ?? []) as any[]) adminMap.set(a.id, a.full_name);
    }

    return NextResponse.json({
      current: (current ?? []).map((r: any) => ({
        key: r.key,
        value: Number(r.value),
      })),
      history: (history ?? []).map((h: any) => ({
        id: h.id,
        key: h.key,
        value: Number(h.value),
        effective_from: h.effective_from,
        changed_by: h.changed_by,
        changed_by_name: h.changed_by ? adminMap.get(h.changed_by) ?? null : null,
        note: h.note,
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[pricing get]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const body = await request.json();
    const updates: Array<{ key: string; value: number; note?: string }> = Array.isArray(
      body?.updates,
    )
      ? body.updates
      : [];

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No updates provided' }, { status: 400 });
    }

    const db = adminClient();

    // Fetch current values so we can log old → new
    const keys = updates.map((u) => u.key);
    const { data: existingRows } = await db
      .from('pricing_settings')
      .select('key, value')
      .in('key', keys);
    const existingMap = new Map<string, number>();
    for (const r of (existingRows ?? []) as any[]) {
      existingMap.set(r.key, Number(r.value));
    }

    // Upsert new values into pricing_settings
    const rows = updates.map((u) => ({ key: u.key, value: Number(u.value) }));
    const { error: upsertError } = await db
      .from('pricing_settings')
      .upsert(rows, { onConflict: 'key' });
    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }

    // Append to history
    const historyRows = updates.map((u) => ({
      key: u.key,
      value: Number(u.value),
      changed_by: admin!.id,
      note: u.note ?? null,
    }));
    const { error: histError } = await db
      .from('pricing_config_history')
      .insert(historyRows);
    if (histError) {
      console.error('[pricing] history insert failed:', histError);
    }

    // Audit log one entry per key
    for (const u of updates) {
      await writeAudit({
        admin: admin!,
        action: 'pricing.update',
        targetType: 'pricing',
        targetId: u.key,
        meta: {
          key: u.key,
          old_value: existingMap.get(u.key) ?? null,
          new_value: Number(u.value),
          note: u.note ?? null,
        },
        request,
      });
    }

    return NextResponse.json({ ok: true, updated: updates.length });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[pricing patch]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
