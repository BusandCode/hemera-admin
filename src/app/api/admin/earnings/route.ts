import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';

// Hemera earnings (the admin wallet): what Hemera keeps from each delivered order
// (customer paid − partner payout) and from subscriptions. Finance scope.
// GET ?range=today|7d|30d|month|all&source=all|echop_order|ewash_order|subscription&page=1
const PAGE_SIZE = 50;

function lagosStartOfDay(d: Date) {
  // Lagos is UTC+1 all year.
  const lagos = new Date(d.getTime() + 60 * 60 * 1000);
  return new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate()) - 60 * 60 * 1000);
}

function rangeStart(range: string): Date | null {
  const now = new Date();
  const today = lagosStartOfDay(now);
  switch (range) {
    case 'today': return today;
    case '7d': return new Date(today.getTime() - 6 * 86400000);
    case '30d': return new Date(today.getTime() - 29 * 86400000);
    case 'month': {
      const lagos = new Date(now.getTime() + 60 * 60 * 1000);
      return new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), 1) - 60 * 60 * 1000);
    }
    default: return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'finance.earnings.view')) {
      return NextResponse.json({ error: 'You need the finance permission to see Hemera earnings.' }, { status: 403 });
    }
    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range') ?? '30d';
    const source = searchParams.get('source') ?? 'all';
    const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
    const from = rangeStart(range);

    const db = adminClient();
    const { data: summary, error: sumError } = await db.rpc('hemera_earnings_summary', {
      p_from: from ? from.toISOString() : null,
      p_to: null,
    });
    if (sumError) {
      const missing = /could not find the function|does not exist|schema cache/i.test(sumError.message);
      return NextResponse.json(
        {
          error: missing
            ? `The database update hemera_push_earnings.sql has not been run yet (or did not finish). Run the whole file in the Supabase SQL editor. Details: ${sumError.message}`
            : `Could not load earnings: ${sumError.message}`,
        },
        { status: 500 },
      );
    }

    let q = db
      .from('platform_earnings')
      .select('id, source, order_id, ref, customer_paid_kobo, partner_kobo, commission_kobo, fees_kobo, discount_kobo, amount_kobo, earned_at', { count: 'exact' })
      .order('earned_at', { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (from) q = q.gte('earned_at', from.toISOString());
    if (source !== 'all') q = q.eq('source', source);
    const { data: rows, count, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ summary, rows: rows ?? [], total: count ?? 0, page, pageSize: PAGE_SIZE });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[earnings]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
