import { adminClient } from '@/lib/auth-server';
import type { CurrentAdmin } from '@/lib/auth-server';

export async function writeAudit(params: {
  admin: CurrentAdmin;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
  request?: Request;
}) {
  try {
    const db = adminClient();
    const ip =
      params.request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    const ua = params.request?.headers.get('user-agent') ?? null;

    await db.from('admin_audit_log').insert({
      admin_id: params.admin.id,
      admin_email: params.admin.email,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId,
      meta: params.meta ?? {},
      ip,
      user_agent: ua,
    });
  } catch (err) {
    console.error('[audit] failed to write:', err);
  }
}
