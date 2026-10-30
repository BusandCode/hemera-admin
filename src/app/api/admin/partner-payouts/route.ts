import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can } from '@/lib/admin/permissions';

// Partner (E-Chop / E-Wash) withdrawal requests from Hemera Business, newest first.
// GET ?status=pending|processing|paid|failed|all
// Actions use PATCH /api/admin/partners/[vendorId]/payouts/[payoutId].
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    if (!can(admin, 'finance.partner_withdrawals.view')) {
      return NextResponse.json({ error: 'You need the finance permission.' }, { status: 403 });
    }
    const status = new URL(request.url).searchParams.get('status') ?? 'pending';
    const db = adminClient();

    let q = db.from('vendor_payouts').select('*').order('created_at', { ascending: false }).limit(300);
    if (status === 'pending') q = q.in('status', ['pending', 'processing']);
    else if (status !== 'all') q = q.eq('status', status);
    const { data: payouts, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const list = (payouts ?? []) as any[];

    const vendorIds = Array.from(new Set(list.map((p) => p.vendor_id).filter(Boolean)));
    const bankIds = Array.from(new Set(list.map((p) => p.bank_account_id).filter(Boolean)));
    const [vendorsRes, banksRes, totalsRes] = await Promise.all([
      vendorIds.length
        ? db.from('vendors').select('id, business_name, category, business_phone').in('id', vendorIds)
        : Promise.resolve({ data: [] as any[] }),
      bankIds.length
        ? db.from('vendor_bank_accounts').select('id, bank_name, account_name, account_number').in('id', bankIds)
        : Promise.resolve({ data: [] as any[] }),
      db.from('vendor_payouts').select('status, amount_kobo'),
    ]);
    const vendorBy = new Map(((vendorsRes.data ?? []) as any[]).map((v) => [v.id, v]));
    const bankBy = new Map(((banksRes.data ?? []) as any[]).map((b) => [b.id, b]));

    const totals = { waiting_count: 0, waiting_kobo: 0, paid_kobo: 0, failed_kobo: 0 };
    for (const t of (totalsRes.data ?? []) as any[]) {
      const st = String(t.status ?? '').toLowerCase();
      const amt = Number(t.amount_kobo ?? 0);
      if (st === 'pending' || st === 'processing') { totals.waiting_count++; totals.waiting_kobo += amt; }
      else if (st === 'paid') totals.paid_kobo += amt;
      else if (st === 'failed') totals.failed_kobo += amt;
    }

    return NextResponse.json({
      rows: list.map((p) => {
        const v = vendorBy.get(p.vendor_id);
        const b = bankBy.get(p.bank_account_id);
        return {
          id: p.id,
          vendor_id: p.vendor_id,
          partner_name: v?.business_name ?? 'Partner',
          partner_kind: v?.category === 'ewash' ? 'ewash' : 'echop',
          partner_phone: v?.business_phone ?? null,
          amount_kobo: Number(p.amount_kobo ?? 0),
          reference: p.reference ?? null,
          status: String(p.status ?? '').toLowerCase(),
          bank_name: b?.bank_name ?? null,
          account_name: b?.account_name ?? null,
          account_number: b?.account_number ?? null,
          created_at: p.created_at ?? null,
          paid_at: p.paid_at ?? null,
        };
      }),
      totals,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner payouts]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
