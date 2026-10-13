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

    const [{ data: plans, error: plansError }, { data: durations, error: durError }] =
      await Promise.all([
        db
          .from('plan_catalog')
          .select(
            'plan_id, name, price_naira, tagline, features, image_url, accent, recommended, monthly_pickups, monthly_items, max_large_items',
          )
          .order('price_naira', { ascending: true }),
        db
          .from('plan_duration_discounts')
          .select('months, save_pct')
          .order('months', { ascending: true }),
      ]);

    if (plansError) return NextResponse.json({ error: plansError.message }, { status: 500 });
    if (durError) return NextResponse.json({ error: durError.message }, { status: 500 });

    return NextResponse.json({
      plans: (plans ?? []).map((p: any) => ({
        ...p,
        price_naira: Number(p.price_naira ?? 0),
        features: Array.isArray(p.features) ? p.features : [],
        monthly_pickups: Number(p.monthly_pickups ?? 0),
        monthly_items: Number(p.monthly_items ?? 0),
        max_large_items: Number(p.max_large_items ?? 0),
      })),
      durations: (durations ?? []).map((d: any) => ({
        months: Number(d.months),
        save_pct: Number(d.save_pct),
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[wash-plans get]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const body = await request.json();
    const plans = Array.isArray(body?.plans) ? body.plans : [];
    const durations = Array.isArray(body?.durations) ? body.durations : [];

    const db = adminClient();

    for (const p of plans) {
      const { error } = await db
        .from('plan_catalog')
        .update({
          name: p.name,
          price_naira: Number(p.price_naira),
          tagline: p.tagline,
          features: p.features,
          image_url: p.image_url,
          accent: p.accent,
          recommended: !!p.recommended,
          monthly_pickups: Number(p.monthly_pickups),
          monthly_items: Number(p.monthly_items),
          max_large_items: Number(p.max_large_items),
        })
        .eq('plan_id', p.plan_id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }

    for (const d of durations) {
      const { error } = await db
        .from('plan_duration_discounts')
        .update({ save_pct: Number(d.save_pct) })
        .eq('months', d.months);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }

    for (const p of plans) {
      await writeAudit({
        admin: admin!,
        action: 'wash_plan.update',
        targetType: 'wash_plan',
        targetId: p.plan_id,
        meta: {
          name: p.name,
          price_naira: p.price_naira,
          features_count: (p.features ?? []).length,
        },
        request,
      });
    }

    return NextResponse.json({
      ok: true,
      updated_plans: plans.length,
      updated_durations: durations.length,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[wash-plans patch]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
