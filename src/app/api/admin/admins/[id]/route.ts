import { NextResponse, type NextRequest } from 'next/server';
import {
  adminClient,
  getRequestAdmin,
  requireSuperadminOrThrow,
} from '@/lib/auth-server';
import { normalizeAdminAccess } from '@/lib/admin/permissions';
import { writeAudit } from '@/lib/admin/audit';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { id } = await params;
    const db = adminClient();

    const { data, error } = await db
      .from('admins')
      .select(
        'id, user_id, email, full_name, phone, role, roles, scopes, status, invited_at, accepted_at, last_login_at, created_at',
      )
      .eq('id', id)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Admin not found' }, { status: 404 });

    return NextResponse.json({ admin: data });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admin detail]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { id } = await params;
    const body = await request.json();

    // Prevent the superadmin from demoting or suspending themselves
    if (id === admin!.id) {
      if (body.role && body.role !== 'superadmin') {
        return NextResponse.json(
          { error: 'You cannot change your own role.' },
          { status: 400 },
        );
      }
      if (body.status === 'suspended') {
        return NextResponse.json(
          { error: 'You cannot suspend your own account.' },
          { status: 400 },
        );
      }
    }

    const update: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.role !== undefined || body.roles !== undefined || body.scopes !== undefined) {
      const access = normalizeAdminAccess({ role: body.role, roles: body.roles, scopes: body.scopes });
      if (!access.ok) return NextResponse.json({ error: access.error }, { status: 400 });
      update.role = access.role;
      update.roles = access.roles;
      update.scopes = access.scopes;
    }
    if (body.status !== undefined) update.status = body.status;
    if (body.full_name !== undefined) update.full_name = body.full_name;
    if (body.phone !== undefined) update.phone = body.phone;

    const db = adminClient();
    const { error } = await db.from('admins').update(update).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAudit({
      admin: admin!,
      action: 'admin.update',
      targetType: 'admin',
      targetId: id,
      meta: update,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admin patch]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getRequestAdmin();
    requireSuperadminOrThrow(admin);

    const { id } = await params;
    if (id === admin!.id) {
      return NextResponse.json(
        { error: 'You cannot delete your own admin account.' },
        { status: 400 },
      );
    }

    const db = adminClient();
    const { data: row } = await db
      .from('admins')
      .select('id, user_id, email')
      .eq('id', id)
      .maybeSingle();

    if (!row) return NextResponse.json({ error: 'Admin not found' }, { status: 404 });

    // Delete the admins row first (cascades / nulls), then the auth user
    const { error: rowError } = await db.from('admins').delete().eq('id', id);
    if (rowError) return NextResponse.json({ error: rowError.message }, { status: 500 });

    if (row.user_id) {
      await db.auth.admin.deleteUser(row.user_id).catch(() => {});
    }

    await writeAudit({
      admin: admin!,
      action: 'admin.delete',
      targetType: 'admin',
      targetId: id,
      meta: { email: row.email },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[admin delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
