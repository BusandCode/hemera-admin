export type CanonicalSubscriptionStatus =
  | 'active'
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
  completed: 'Completed',
  pending: 'Pending',
  cancelled: 'Cancelled',
};

export const SUBSCRIPTION_STATUS_STYLES: Record<CanonicalSubscriptionStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  completed: 'bg-blue-50 text-blue-700 ring-blue-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
};

export function monthsToLabel(months: number | null | undefined): string {
  if (!months || months < 1) return '—';
  return months === 1 ? '1 Month' : `${months} Months`;
}
