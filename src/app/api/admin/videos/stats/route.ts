import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { needsVideoUpdate } from '@/lib/admin/videos';

// Thrud numbers for the admin: totals, most liked / most commented videos, top restaurants.
export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.videos.view');
    const { data, error } = await adminClient().rpc('hemera_thrud_stats', { p_top: 5 });
    if (error) {
      const msg = /hemera_thrud_stats/.test(error.message)
        ? 'Run hemera_thrud_search.sql in Supabase to see Thrud stats.'
        : needsVideoUpdate(error.message);
      return NextResponse.json({ error: msg }, { status: 500 });
    }
    return NextResponse.json(data ?? {});
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[videos stats]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
