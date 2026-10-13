import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'vendors');

    const { id } = await params;
    const db = adminClient();

    const { data, error } = await db
      .from('vendor_applications')
      .select(
        'id, type, applicant_name, email, phone, store_name, store_description, address, state, lga, status, rejection_reason, approved_partner_id, reviewed_at, created_at',
      )
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

    return NextResponse.json({ application: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[vendor application detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
