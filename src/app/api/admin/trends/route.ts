import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

const KINDS = ['restaurants', 'products', 'liked', 'commented'];

// Hemera Trend: ranked restaurants / food / Thrud videos for a period, plus the latest records.
export async function GET(req: Request) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.orders.view', 'echop.products.view', 'echop.videos.view']);
    const url = new URL(req.url);
    const kind = url.searchParams.get('kind') ?? 'restaurants';
    if (!KINDS.includes(kind)) return NextResponse.json({ error: 'Unknown trend.' }, { status: 400 });
    const days = Math.max(0, Math.min(3650, Number(url.searchParams.get('days') ?? 30) || 0));

    const { data, error } = await adminClient().rpc('hemera_trends', { p_kind: kind, p_days: days, p_limit: 50 });
    if (error) {
      const msg = /hemera_trends/.test(error.message) && /could not find the function|does not exist/i.test(error.message)
        ? 'Run hemera_trends.sql in Supabase to see Hemera Trend.'
        : `Hemera Trend: ${error.message}`;
      return NextResponse.json({ error: msg }, { status: 500 });
    }
    return NextResponse.json(data ?? { kind, days, rows: [], activity: [], totals: {} });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[trends]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
