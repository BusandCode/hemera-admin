import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';
import { can, domainOf, isSuperadmin } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';
import { getUserRoles } from '@/lib/admin/user-roles';

// Account controls from the user's profile in admin.
//   POST { action: 'suspend' | 'reactivate' | 'delete' | 'restore', reason }
// suspend    → login blocked, customer account suspended, partner suspended (no orders).
// reactivate → all of that undone.
// delete     → access removed and the account hidden from the apps. NOTHING is erased: orders,
//              payments, wallet and history stay for accounting, compliance and disputes.
// restore    → a deleted account can sign in and use Hemera again.
const LONG_BAN = '876000h'; // ~100 years

type Action = 'suspend' | 'reactivate' | 'delete' | 'restore';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { action?: string; reason?: string };
    const action = (['suspend', 'reactivate', 'delete', 'restore'] as const).find((a) => a === body?.action) as Action | undefined;
    const reason = String(body?.reason ?? '').trim().slice(0, 300);
    if (!action) return NextResponse.json({ error: 'Choose suspend, reactivate, delete or restore.' }, { status: 400 });
    if ((action === 'suspend' || action === 'delete') && reason.length < 3) {
      return NextResponse.json({ error: 'Give a reason (at least 3 characters). It is saved in the audit log.' }, { status: 400 });
    }
    if (id === admin!.user_id) return NextResponse.json({ error: "You can't change your own account here." }, { status: 400 });

    const db = adminClient();
    const [{ data: authRes }, { data: profile }, { data: vendor }] = await Promise.all([
      db.auth.admin.getUserById(id),
      db.from('profiles').select('*').eq('id', id).maybeSingle(),
      db.from('vendors').select('id, business_name, category, status, deleted_at').eq('user_id', id).maybeSingle(),
    ]);
    const authUser = (authRes as any)?.user;
    if (!authUser && !profile) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    const roles = (await getUserRoles(db, [id])).get(id) ?? [];
    const v = vendor as any;

    // Permission: every kind of account this login is needs its own permission.
    if (roles.some((r) => r.key === 'admin') && !isSuperadmin(admin)) {
      return NextResponse.json({ error: 'Only a superadmin can change an admin login.' }, { status: 403 });
    }
    if (v) {
      const perm = `${domainOf(v.category)}.partners.${action === 'delete' || action === 'restore' ? 'delete' : 'edit'}`;
      if (!can(admin, perm)) return NextResponse.json({ error: "You don't have access to this." }, { status: 403 });
    }
    if (roles.some((r) => r.key === 'customer') && !can(admin, 'support.customers.edit')) {
      return NextResponse.json({ error: "You don't have access to this." }, { status: 403 });
    }

    const now = new Date().toISOString();
    const fail = (what: string, e: { message?: string } | null | undefined) =>
      NextResponse.json({ error: `Could not ${what}: ${e?.message ?? 'unknown error'}` }, { status: 500 });

    if (action === 'suspend' || action === 'delete') {
      if (action === 'suspend' && profile?.account_status === 'deleted') {
        return NextResponse.json({ error: 'This account is deleted. Restore it first.' }, { status: 409 });
      }
      if (authUser) {
        const { error } = await db.auth.admin.updateUserById(id, { ban_duration: LONG_BAN } as any);
        if (error) return fail('block the login', error);
      }
      if (profile) {
        const upd: Record<string, any> = { account_status: action === 'delete' ? 'deleted' : 'suspended', status_changed_at: now };
        if (action === 'delete') upd.deleted_at = now;
        const { error } = await db.from('profiles').update(upd).eq('id', id);
        if (error) return fail('update the account', error);
      }
      if (v) {
        const upd: Record<string, any> = { accepting_orders: false };
        if (v.status === 'active') upd.status = 'suspended';
        if (action === 'delete' && !v.deleted_at) upd.deleted_at = now;
        const { error } = await db.from('vendors').update(upd).eq('id', v.id);
        if (error) return fail('update the partner', error);
      }
      if (action === 'delete') {
        await db.from('account_deletions').insert({ user_id: id, email: authUser?.email ?? null, reason: `Deleted by admin: ${reason}` });
      }
    } else {
      if (action === 'reactivate' && profile?.account_status === 'deleted') {
        return NextResponse.json({ error: 'This account is deleted. Use Restore.' }, { status: 409 });
      }
      if (authUser) {
        const { error } = await db.auth.admin.updateUserById(id, { ban_duration: 'none' } as any);
        if (error) return fail('unblock the login', error);
      }
      if (profile) {
        const upd: Record<string, any> = { account_status: 'active', status_changed_at: now };
        if (action === 'restore') upd.deleted_at = null;
        const { error } = await db.from('profiles').update(upd).eq('id', id);
        if (error) return fail('update the account', error);
      }
      if (action === 'restore') {
        await db.from('reserved_emails').delete().eq('user_id', id);   // the email belongs to this account again
      }
      if (v) {
        const upd: Record<string, any> = {};
        if (action === 'restore' && v.deleted_at) upd.deleted_at = null;
        if (v.status === 'suspended') upd.status = 'active';
        if (Object.keys(upd).length) {
          const { error } = await db.from('vendors').update(upd).eq('id', v.id);
          if (error) return fail('update the partner', error);
        }
      }
    }

    await writeAudit({
      admin: admin!,
      action: `account.${action}`,
      targetType: 'user',
      targetId: id,
      meta: { email: authUser?.email ?? null, partner: v?.business_name ?? null, reason: reason || undefined },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[account status]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
