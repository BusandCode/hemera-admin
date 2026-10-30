import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { getCheckoutSplit } from '@/lib/admin/checkouts';

// GET /api/admin/checkouts?tx_ref=...  → the payment, its split per restaurant, and the orders.
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.orders.view');

    const txRef = (new URL(request.url).searchParams.get('tx_ref') ?? '').trim();
    if (!txRef) return NextResponse.json({ error: 'tx_ref is required' }, { status: 400 });

    return NextResponse.json(await getCheckoutSplit(adminClient(), txRef));
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[checkout split]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
