import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type AdminRole =
  | 'superadmin'
  | 'food_admin'
  | 'laundry_admin'
  | 'eplan_admin'
  | 'finance_admin'
  | 'support_admin'
  | 'vendor_manager';

export type Admin = {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: AdminRole;
  scopes: string[];
  status: 'invited' | 'active' | 'suspended' | 'deleted';
};

/**
 * Returns the current admin row for the signed-in user, or null if the
 * user is not signed in, not an admin, or suspended.
 * Cached per-request.
 */
export const getCurrentAdmin = cache(async (): Promise<Admin | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('admins')
    .select('id, user_id, email, full_name, phone, role, scopes, status')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('[auth] admin lookup failed:', error.message);
    return null;
  }

  if (!data) return null;
  if (data.status !== 'active') return null;

  return data as Admin;
});

/**
 * For use inside /admin/* layout.
 * Redirects to /login when the user isn't an active admin.
 */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect('/login?error=not_admin');
  return admin;
}

export function isSuperadmin(admin: Admin): boolean {
  return admin.role === 'superadmin';
}

export function hasScope(admin: Admin, scope: string): boolean {
  return admin.role === 'superadmin' || admin.scopes.includes(scope);
}