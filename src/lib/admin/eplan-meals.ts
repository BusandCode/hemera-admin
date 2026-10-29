// Shared bits for E-Plan meal management (admin only — the procurement cost never goes to the app).
export const MEAL_COLUMNS =
  'id, plan_id, meal_name, restaurant_name, amount_kobo, status, title, subtitle, dispatched_at, delivered_at, resolved_at, charged, charged_kobo, failed_confirmed, created_at';

export function canManageEplan(admin: any): boolean {
  if (!admin) return false;
  if (admin.role === 'superadmin') return true;
  return Array.isArray(admin.scopes) && (admin.scopes.includes('eplan') || admin.scopes.includes('finance'));
}

/** "missing: Enter the meal…" → "Enter the meal…" */
export function dbMessage(message: string): string {
  const m = String(message ?? '');
  const i = m.indexOf(': ');
  return i > 0 && /^[a-z_]+$/.test(m.slice(0, i)) ? m.slice(i + 2) : m;
}

export function toKobo(naira: unknown): number | null {
  if (naira === undefined || naira === null || naira === '') return null;
  const n = Number(naira);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
