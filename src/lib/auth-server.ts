import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

export type AdminRole =
  | 'superadmin'
  | 'food_admin'
  | 'laundry_admin'
  | 'eplan_admin'
  | 'finance_admin'
  | 'support_admin'
  | 'vendor_manager';

export type CurrentAdmin = {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  scopes: string[];
};

/**
 * Reads the caller's admin row using their own session.
 * Use in API routes to check "is this caller a valid admin?"
 */
export async function getRequestAdmin(): Promise<CurrentAdmin | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('admins')
    .select('id, user_id, email, full_name, role, scopes, status')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !data || data.status !== 'active') return null;

  return {
    id: data.id,
    user_id: data.user_id,
    email: data.email,
    full_name: data.full_name,
    role: data.role as AdminRole,
    scopes: data.scopes ?? [],
  };
}

export function requireAdminOrThrow(admin: CurrentAdmin | null): CurrentAdmin {
  if (!admin) {
    throw new Response(JSON.stringify({ error: 'Not authorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  return admin;
}

export function requireSuperadminOrThrow(admin: CurrentAdmin | null): CurrentAdmin {
  const a = requireAdminOrThrow(admin);
  if (a.role !== 'superadmin') {
    throw new Response(JSON.stringify({ error: 'Superadmin required' }), {
      status: 403,
      headers: { 'content-type': 'application/json' },
    });
  }
  return a;
}

export function requireScopeOrThrow(admin: CurrentAdmin | null, scope: string): CurrentAdmin {
  const a = requireAdminOrThrow(admin);
  if (a.role === 'superadmin') return a;
  if (!a.scopes.includes(scope)) {
    throw new Response(JSON.stringify({ error: `Missing scope: ${scope}` }), {
      status: 403,
      headers: { 'content-type': 'application/json' },
    });
  }
  return a;
}

/**
 * Service-role client. Bypasses RLS. Server only.
 */
export function adminClient() {
  return createServiceRoleClient();
}