import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { ANY_ACCOUNT_VIEW, canSeeAccount } from '@/lib/admin/account-access';
import { getUserRoles } from '@/lib/admin/user-roles';
import { accountStatus } from '@/lib/admin/account-status';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ANY_ACCOUNT_VIEW);

    const { id } = await params;
    const db = adminClient();
    if (!(await canSeeAccount(db, admin, id))) {
      return NextResponse.json({ error: "You don't have permission to open this account." }, { status: 403 });
    }

    const [profileResult, authUserResult] = await Promise.all([
      db
        .from('profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle(),
      db.auth.admin.getUserById(id),
    ]);

    if (profileResult.error) {
      return NextResponse.json({ error: profileResult.error.message }, { status: 500 });
    }
    const authUser = (authUserResult as any)?.data?.user;
    // Partners who never used the customer app have a login but no customer profile.
    if (!profileResult.data && !authUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    // Partner (Hemera Business) details, used when the customer profile doesn't have them.
    const { data: vendorRow } = await db
      .from('vendors')
      .select('id, business_name, category, status, business_phone, business_email, address, state, lga, logo_url, created_at, deleted_at')
      .eq('user_id', id)
      .maybeSingle();
    const v = (vendorRow ?? null) as any;

    const profile = profileResult.data ?? {
      id,
      full_name: (authUser?.user_metadata?.full_name as string | undefined) ?? v?.business_name ?? null,
      phone: v?.business_phone ?? authUser?.phone ?? null,
      gender: null,
      photo_url: null,
      created_at: authUser?.created_at ?? v?.created_at,
    };
    const roles = (await getUserRoles(db, [id])).get(id) ?? [];

    const [walletResult, addressesResult, ordersResult, paymentsResult] = await Promise.all([
      db.from('wallets').select('balance_kobo').eq('user_id', id).maybeSingle(),
      db
        .from('addresses')
        .select('id, label, full_address, details, state, lga, is_default')
        .eq('user_id', id)
        .order('is_default', { ascending: false }),
      db
        .from('orders')
        .select('id, order_type, status, total_kobo, metadata, created_at')
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .limit(20),
      db
        .from('wallet_transactions')
        .select('id, tx_ref, title, amount_kobo, status, purpose, created_at')
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const authData = (authUserResult as any)?.data?.user;
    const status = accountStatus(profileResult.data as any, v, authData, roles.some((r) => r.key === 'customer'));
    const isAdminLogin = roles.some((r) => r.key === 'admin');

    const addresses = addressesResult.data ?? [];
    // Location = the default address; if that has no state, the newest address that does.
    const defaultAddr =
      addresses.find((a: any) => a.is_default && (a.state || a.lga)) ??
      addresses.find((a: any) => a.state || a.lga);

    return NextResponse.json({
      user: {
        id: profile.id,
        full_name: profile.full_name,
        email: authData?.email ?? null,
        phone: profile.phone || v?.business_phone || null,
        gender: v ? null : profile.gender,
        photo_url: profile.photo_url || v?.logo_url || null,
        // Partners: their business location when they have no saved delivery address.
        state: defaultAddr?.state ?? v?.state ?? null,
        lga: defaultAddr?.lga ?? v?.lga ?? null,
        address: v?.address ?? null,
        wallet_balance_kobo: Number(walletResult.data?.balance_kobo ?? 0),
        status,
        deleted_at: (profileResult.data as any)?.deleted_at ?? v?.deleted_at ?? null,
        status_changed_at: (profileResult.data as any)?.status_changed_at ?? null,
        is_admin_login: isAdminLogin,
        roles,
        created_at: profile.created_at,
      },
      partner: v
        ? {
            id: v.id,
            business_name: v.business_name,
            category: v.category,
            kind_label: v.category === 'ewash' ? 'E-Wash' : 'E-Chop',
            status: v.status,
            deleted_at: v.deleted_at ?? null,
            business_email: v.business_email || null,
            business_phone: v.business_phone || null,
            address: v.address || null,
            state: v.state || null,
            lga: v.lga || null,
            logo_url: v.logo_url || null,
          }
        : null,
      addresses,
      recent_orders: (ordersResult.data ?? []).map((o: any) => ({
        id: o.id,
        order_type: o.order_type,
        status: o.status,
        total_kobo: Number(o.total_kobo ?? 0),
        ref: o.metadata?.ref ?? null,
        created_at: o.created_at,
      })),
      recent_payments: paymentsResult.data ?? [],
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[user detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
