import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);

    const db = adminClient();

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Parallel queries
    const [
      { count: userCount },
      { count: ordersToday },
      { data: recentTxns },
      { count: pendingWithdrawals },
      { count: ewashPartners },
      { count: echopPartners },
      { count: eplanActiveCount },
      { data: recentOrdersRaw },
    ] = await Promise.all([
      db.from('profiles').select('id', { count: 'exact', head: true }),
      db
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', startOfToday.toISOString())
        .or('metadata->>kind.is.null,metadata->>kind.neq.subscription'),   // plan purchases aren't orders
      db
        .from('wallet_transactions')
        .select('amount_kobo, purpose, created_at')
        .eq('status', 'success')
        .gte('created_at', thirtyDaysAgo.toISOString()),
      db
        .from('withdrawal_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
      // E-Wash / E-Chop partners: approved rows in `vendors`
      db
        .from('vendors')
        .select('id', { count: 'exact', head: true })
        .eq('category', 'ewash')
        .eq('status', 'active'),
      db
        .from('vendors')
        .select('id', { count: 'exact', head: true })
        .eq('category', 'echop')
        .eq('status', 'active'),
      db
        .from('eplan_plans')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'active'),
      db
        .from('orders')
        .select('id, order_type, status, total_kobo, metadata, created_at')
        .or('metadata->>kind.is.null,metadata->>kind.neq.subscription')
        .order('created_at', { ascending: false })
        .limit(8),
    ]);

    let revenue30d = 0;
    for (const t of (recentTxns ?? []) as any[]) {
      revenue30d += Number(t.amount_kobo ?? 0);
    }

    return NextResponse.json({
      stats: {
        users: userCount ?? 0,
        orders_today: ordersToday ?? 0,
        revenue_30d_kobo: revenue30d,
        pending_withdrawals: pendingWithdrawals ?? 0,
        ewash_partners: ewashPartners ?? 0,
        echop_partners: echopPartners ?? 0,
        eplan_active: eplanActiveCount ?? 0,
      },
      recent_orders: (recentOrdersRaw ?? []).map((o: any) => ({
        id: o.id,
        ref: o.metadata?.ref ?? null,
        order_type: o.order_type,
        status: o.status,
        total_kobo: Number(o.total_kobo ?? 0),
        created_at: o.created_at,
      })),
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[dashboard]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
