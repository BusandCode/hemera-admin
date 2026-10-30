import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';
import { normalizeAdminAccess } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const db = adminClient();
    const { data, error } = await db
      .from('admins')
      .select(
        'id, user_id, email, full_name, phone, role, roles, scopes, status, invited_at, accepted_at, last_login_at, created_at',
      )
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ rows: data ?? [], total: (data ?? []).length });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admins list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const body = await request.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const full_name = String(body?.full_name ?? '').trim();
    const phone = body?.phone ? String(body.phone).trim() : null;
    const access = normalizeAdminAccess({ role: body?.role, roles: body?.roles, scopes: body?.scopes });
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: 400 });
    const { role, roles, scopes } = access;
    const initialPassword: string | null = body?.initialPassword
      ? String(body.initialPassword)
      : null;

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
    }
    if (!full_name) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }
    if (initialPassword && initialPassword.length < 8) {
      return NextResponse.json(
        { error: 'Initial password must be at least 8 characters.' },
        { status: 400 },
      );
    }

    const db = adminClient();

    const { data: existing } = await db
      .from('admins')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'An admin with that email already exists.' },
        { status: 409 },
      );
    }

    let userId: string | null = null;

    if (initialPassword) {
      // Create the user immediately with the chosen password, marked as confirmed.
      const { data: created, error: createError } = await db.auth.admin.createUser({
        email,
        password: initialPassword,
        email_confirm: true,
        user_metadata: { full_name, phone, role: 'admin' },
      });

      if (createError || !created?.user) {
        return NextResponse.json(
          { error: createError?.message ?? 'Could not create the user' },
          { status: 500 },
        );
      }

      userId = created.user.id;
    } else {
      // Standard invite flow — user sets their own password
      const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/login`;
      const { data: invited, error: inviteError } = await db.auth.admin.inviteUserByEmail(
        email,
        { data: { full_name, phone, role: 'admin' }, redirectTo },
      );

      if (inviteError || !invited?.user) {
        return NextResponse.json(
          { error: inviteError?.message ?? 'Could not send invite' },
          { status: 500 },
        );
      }

      userId = invited.user.id;
    }

    // Create the admins row
    const { data: adminRow, error: adminError } = await db
      .from('admins')
      .insert({
        user_id: userId,
        email,
        full_name,
        phone,
        role,
        roles,
        scopes,
        status: initialPassword ? 'active' : 'invited',
        invited_by: admin!.id,
        accepted_at: initialPassword ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (adminError) {
      if (userId) {
        await db.auth.admin.deleteUser(userId).catch(() => {});
      }
      return NextResponse.json({ error: adminError.message }, { status: 500 });
    }

    await writeAudit({
      admin: admin!,
      action: initialPassword ? 'admin.create_with_password' : 'admin.invite',
      targetType: 'admin',
      targetId: adminRow.id,
      meta: { email, role, roles, scopes, used_password: !!initialPassword },
      request,
    });

    return NextResponse.json({ ok: true, admin: adminRow });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admin invite]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
