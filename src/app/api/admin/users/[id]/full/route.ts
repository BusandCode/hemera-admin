import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { ANY_ACCOUNT_VIEW, canSeeAccount } from '@/lib/admin/account-access';
import { getFullRecord } from '@/lib/admin/full-record';

// Everything stored about one account (customer, partner and admin data), for the "Full record" view.
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ANY_ACCOUNT_VIEW);

    const { id } = await params;
    if (!(await canSeeAccount(adminClient(), admin, id))) {
      return NextResponse.json({ error: "You don't have permission to open this account." }, { status: 403 });
    }
    const sections = await getFullRecord(adminClient(), id);
    if (sections.length === 0) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    return NextResponse.json({ sections });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[user full record]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
