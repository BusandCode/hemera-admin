export type CanonicalSubscriptionStatus =
  | 'active'
  | 'suspended'
  | 'completed'
  | 'pending'
  | 'cancelled';

/**
 * Maps a raw order status for a subscription to a canonical subscription
 * status. Subscriptions are stored as ewash orders with kind=subscription,
 * so the raw value comes from orders.status — a completely different
 * vocabulary from regular order statuses.
 */
export function normalizeSubscriptionStatus(
  raw: string | null | undefined,
): CanonicalSubscriptionStatus {
  if (!raw) return 'pending';

  const key = String(raw).trim().toLowerCase().replace(/[\s_]+/g, '-');

  switch (key) {
    case 'delivered':
    case 'completed':
    case 'complete':
    case 'fulfilled':
    case 'done':
      return 'completed';

    case 'placed':
    case 'paid':
    case 'confirmed':
    case 'active':
    case 'approved':
    case 'processing':
      return 'active';

    case 'pending':
    case 'initiated':
    case 'created':
      return 'pending';

    case 'cancelled':
    case 'canceled':
    case 'cancel':
    case 'failed':
    case 'rejected':
    case 'refunded':
    case 'expired':
      return 'cancelled';

    default:
      return 'pending';
  }
}

export const SUBSCRIPTION_STATUS_LABELS: Record<CanonicalSubscriptionStatus, string> = {
  active: 'Active',
  suspended: 'Suspended',
  completed: 'Completed',
  pending: 'Pending',
  cancelled: 'Cancelled',
};

export const SUBSCRIPTION_STATUS_STYLES: Record<CanonicalSubscriptionStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  suspended: 'bg-orange-50 text-orange-700 ring-orange-200',
  completed: 'bg-blue-50 text-blue-700 ring-blue-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
};

export function monthsToLabel(months: number | null | undefined): string {
  if (!months || months < 1) return '—';
  return months === 1 ? '1 Month' : `${months} Months`;
}

// ---------------------------------------------------------------------------
// A subscription (the payment, an `orders` row) and its plan (`wash_plans`) aren't linked by id.
// The plan is the customer's wash_plans row created closest to the payment (within a day).
export type WashPlanRow = {
  id: string;
  user_id: string;
  plan_name: string;
  status: string;
  starts_at: string;
  ends_at: string;
  created_at: string | null;
  duration_months: number;
  rollover_pickups: number;
  rollover_items: number;
  rollover_large: number;
  suspended_at?: string | null;
  status_reason?: string | null;
  status_changed_at?: string | null;
};

export function planForOrder<T extends { user_id: string; created_at: string | null; starts_at?: string | null }>(
  order: { user_id: string; created_at: string },
  plans: T[],
): T | null {
  const t = new Date(order.created_at).getTime();
  let best: T | null = null;
  let bestGap = 24 * 3600 * 1000;
  for (const p of plans) {
    if (p.user_id !== order.user_id) continue;
    const pt = new Date(p.created_at ?? p.starts_at ?? 0).getTime();
    const gap = Math.abs(pt - t);
    if (gap <= bestGap) { best = p; bestGap = gap; }
  }
  return best;
}

/** What the admin should see: the plan's state when we know the plan, otherwise the payment's state. */
export function subscriptionStatus(orderStatus: string | null | undefined, plan: { status: string; ends_at: string } | null): CanonicalSubscriptionStatus {
  if (!plan) return normalizeSubscriptionStatus(orderStatus);
  if (plan.status === 'suspended') return 'suspended';
  if (plan.status === 'cancelled') return 'cancelled';
  if (plan.status === 'completed') return 'completed';
  if (plan.status === 'active') return new Date(plan.ends_at).getTime() > Date.now() ? 'active' : 'completed';
  return normalizeSubscriptionStatus(orderStatus);
}
