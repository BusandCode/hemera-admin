import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can, domainOf } from '@/lib/admin/permissions';
import {
  VENDOR_COLUMNS,
  authInfo,
  canReview,
  toApplication,
  type VendorRow,
} from '@/lib/admin/vendors';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });

    const { id } = await params;
    const db = adminClient();

    const { data, error } = await db
      .from('vendors')
      .select(VENDOR_COLUMNS)
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

    const v = data as VendorRow;
    if (!can(admin, `${domainOf(v.category)}.partners.view`)) {
      return NextResponse.json({ error: 'Missing scope: vendors' }, { status: 403 });
    }

    return NextResponse.json({ application: toApplication(v, await authInfo(db, v.user_id)) });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
