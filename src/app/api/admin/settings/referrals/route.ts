import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';

const FOOD_KEY = 'referral_food_discount';
const LAUNDRY_KEY = 'referral_laundry_percent';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const db = adminClient();
    const { data, error } = await db
      .from('pricing_settings')
      .select('key, value')
      .in('key', [FOOD_KEY, LAUNDRY_KEY]);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const map = new Map<string, number>();
    for (const r of (data ?? []) as any[]) map.set(r.key, Number(r.value));

    return NextResponse.json({
      food_discount: map.get(FOOD_KEY) ?? 1000,
      laundry_percent: map.get(LAUNDRY_KEY) ?? 5,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[referral settings get]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const body = await request.json();
    const food_discount = Number(body?.food_discount ?? 0);
    const laundry_percent = Number(body?.laundry_percent ?? 0);

    if (!Number.isFinite(food_discount) || food_discount < 0) {
      return NextResponse.json({ error: 'Food discount must be ≥ 0' }, { status: 400 });
    }
    if (!Number.isFinite(laundry_percent) || laundry_percent < 0 || laundry_percent > 100) {
      return NextResponse.json(
        { error: 'Laundry percent must be between 0 and 100' },
        { status: 400 },
      );
    }

    const db = adminClient();

    // Upsert both keys
    const { error: upsertError } = await db
      .from('pricing_settings')
      .upsert(
        [
          { key: FOOD_KEY, value: food_discount },
          { key: LAUNDRY_KEY, value: laundry_percent },
        ],
        { onConflict: 'key' },
      );
    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }

    // History
    await db.from('pricing_config_history').insert([
      { key: FOOD_KEY, value: food_discount, changed_by: admin!.id, note: 'via Settings' },
      { key: LAUNDRY_KEY, value: laundry_percent, changed_by: admin!.id, note: 'via Settings' },
    ]);

    await writeAudit({
      admin: admin!,
      action: 'referral_settings.update',
      targetType: 'settings',
      targetId: 'referrals',
      meta: { food_discount, laundry_percent },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[referral settings patch]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
