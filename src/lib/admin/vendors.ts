// Shared helpers for admin routes that read the `vendors` table.
// `vendors` is the single source of truth for partners:
//   category 'ewash' → E-Wash partner (laundry)
//   category 'echop' → E-Chop partner (food)
//   status: pending → shows in Partner requests
//           active / suspended → shows in the E-Wash / E-Chop partner lists
//           rejected → shows in Partner requests under "Rejected"

export const VENDOR_COLUMNS =
  'id, user_id, business_name, category, business_phone, business_email, address, state, lga, logo_url, accepting_orders, status, rejection_reason, approved_at, created_at, updated_at, deleted_at';

export type VendorCategory = 'echop' | 'ewash';
export type VendorStatus = 'pending' | 'active' | 'suspended' | 'rejected';

export type VendorRow = {
  id: string;
  user_id: string;
  business_name: string;
  category: VendorCategory;
  business_phone: string | null;
  business_email: string | null;
  address: string | null;
  state: string | null;
  lga: string | null;
  logo_url: string | null;
  accepting_orders: boolean;
  status: VendorStatus;
  rejection_reason: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export function partnerLabel(category: string): string {
  return category === 'echop' ? 'E-Chop' : 'E-Wash';
}

/** Admin scope needed to manage a partner of this category. */
export function scopeFor(category: string): 'food' | 'ewash' {
  return category === 'echop' ? 'food' : 'ewash';
}

export function hasScope(admin: any, scope: string): boolean {
  if (!admin) return false;
  if (admin.role === 'superadmin') return true;
  return Array.isArray(admin.scopes) && admin.scopes.includes(scope);
}

/** Can review partner requests of this category: the 'vendors' scope
 *  (used by the original Partner Requests routes) or the category scope. */
export function canReview(admin: any, category: string): boolean {
  return hasScope(admin, 'vendors') || hasScope(admin, scopeFor(category));
}

/** Partner-request status shown in the admin, from the vendor status. */
export function requestStatus(status: string): 'review' | 'approved' | 'rejected' {
  if (status === 'pending') return 'review';
  if (status === 'rejected') return 'rejected';
  return 'approved'; // active or suspended
}

/** Applicant name + login email from the auth user (signup stores full_name in metadata). */
export async function authInfo(db: any, userId: string) {
  try {
    const { data } = await db.auth.admin.getUserById(userId);
    const u = data?.user;
    return {
      name: (u?.user_metadata?.full_name as string | undefined)?.trim() || null,
      email: (u?.email as string | undefined) ?? null,
    };
  } catch {
    return { name: null, email: null };
  }
}

export function toApplication(v: VendorRow, auth: { name: string | null; email: string | null }) {
  return {
    id: v.id,
    type: v.category,
    store_name: v.business_name,
    applicant_name: auth.name ?? v.business_name,
    email: v.business_email || auth.email || null,
    phone: v.business_phone || null,
    address: v.address || null,
    state: v.state || null,
    lga: v.lga || null,
    store_description: null as string | null,
    status: requestStatus(v.status),
    vendor_status: v.status,
    reviewed_at: v.approved_at,
    approved_partner_id: v.status === 'active' || v.status === 'suspended' ? v.id : null,
    rejection_reason: v.rejection_reason,
    deleted_at: (v as { deleted_at?: string | null }).deleted_at ?? null,
    created_at: v.created_at,
  };
}

// ---------------------------------------------------------------------------
// Orders + earnings — same rules as the partner app (src/lib/earnings.ts and
// src/components/orders/statusFlow.ts) so admin and partner see the same numbers.
// ---------------------------------------------------------------------------
export type VendorStage =
  | 'new'
  | 'accepted'
  | 'picked-up'
  | 'processing'
  | 'ready'
  | 'out-for-delivery'
  | 'delivered'
  | 'cancelled';

const STATUS_ALIASES: Record<string, VendorStage> = {
  scheduled: 'new',
  broadcast: 'new',
  pending: 'new',
  placed: 'new',
  received: 'new',
  accepted: 'accepted',
  confirmed: 'accepted',
  preparing: 'processing',
  'picked-up': 'picked-up',
  'pickup-received': 'picked-up',
  processing: 'processing',
  ready: 'ready',
  'ready-for-dispatch': 'ready',
  'out-for-delivery': 'out-for-delivery',
  delivered: 'delivered',
  completed: 'delivered',
  cancelled: 'cancelled',
  cancelled_by_vendor: 'cancelled',
  canceled: 'cancelled',
  rejected: 'cancelled',
};

export function toStage(raw: string | null | undefined): VendorStage {
  const s = String(raw ?? '').toLowerCase().trim();
  return STATUS_ALIASES[s] ?? 'new';
}

export const STAGE_LABEL: Record<VendorStage, string> = {
  new: 'New',
  accepted: 'Accepted',
  'picked-up': 'Picked up',
  processing: 'Processing',
  ready: 'Ready',
  'out-for-delivery': 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYOUT_STATUSES = ['pending', 'processing', 'paid', 'failed'] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export function computeEarnings(
  orders: { total_kobo: number | string | null; payout_kobo?: number | string | null; status: string | null }[],
  payouts: { amount_kobo: number | string | null; status: string | null }[],
) {
  let earnedKobo = 0;
  for (const o of orders) {
    // What the partner is owed (food minus commission); older orders use the order total.
    if (toStage(o.status) === 'delivered') earnedKobo += Number(o.payout_kobo ?? o.total_kobo ?? 0);
  }
  let paidOutKobo = 0;
  let pendingKobo = 0;
  for (const p of payouts) {
    const st = String(p.status ?? '').toLowerCase();
    if (st === 'paid') paidOutKobo += Number(p.amount_kobo ?? 0);
    else if (st === 'pending' || st === 'processing') pendingKobo += Number(p.amount_kobo ?? 0);
  }
  return {
    earnedKobo,
    pendingKobo,
    paidOutKobo,
    availableKobo: Math.max(0, earnedKobo - paidOutKobo - pendingKobo),
  };
}
