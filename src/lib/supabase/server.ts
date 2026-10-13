import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

/**
 * Server client, scoped to the current signed-in user.
 * Use this in server components, server actions, and route handlers
 * when you want the user's RLS rules to apply.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component. Safe to ignore when
            // middleware is refreshing sessions.
          }
        },
      },
    },
  );
}

/**
 * Service-role client. BYPASSES RLS.
 * Server-only. Never import this from a file with "use client".
 * Use for: creating auth users, sending pushes, admin writes that
 * need elevated access.
 */
export function createServiceRoleClient() {
  return createAdminClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
}