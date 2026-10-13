/**
 * Canonical Hemera order statuses. Different per order type because
 * E-Chop and E-Wash have different lifecycles.
 *
 *   E-Chop:  pending → approved → preparing → ready → picked_up →
 *            out_for_delivery → delivered
 *
 *   E-Wash:  pending → approved → picked_up → processing →
 *            out_for_delivery → delivered
 *
 * Both can end in `cancelled`.
 */

export const ECHOP_STATUSES = [
  'pending',
  'approved',
  'preparing',
  'ready',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

export const EWASH_STATUSES = [
  'pending',
  'approved',
  'picked_up',
  'processing',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

export type EchopStatus = (typeof ECHOP_STATUSES)[number];
export type EwashStatus = (typeof EWASH_STATUSES)[number];
export type CanonicalOrderStatus = EchopStatus | EwashStatus;

/** The full set for unions/checks. */
export const CANONICAL_ORDER_STATUSES: CanonicalOrderStatus[] = [
  'pending',
  'approved',
  'preparing',
  'ready',
  'picked_up',
  'processing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

/** Which statuses apply to which order type. */
export function statusesForType(type: 'echop' | 'ewash'): CanonicalOrderStatus[] {
  return type === 'ewash' ? [...EWASH_STATUSES] : [...ECHOP_STATUSES];
}

/** Human-readable labels. */
export const ORDER_STATUS_LABELS: Record<CanonicalOrderStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  preparing: 'Preparing',
  ready: 'Ready',
  picked_up: 'Picked Up',
  processing: 'Processing',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Tailwind classes per status. */
export const ORDER_STATUS_STYLES: Record<CanonicalOrderStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  preparing: 'bg-blue-50 text-blue-700 ring-blue-200',
  ready: 'bg-blue-50 text-blue-700 ring-blue-200',
  picked_up: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  processing: 'bg-blue-50 text-blue-700 ring-blue-200',
  out_for_delivery: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  delivered: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
};

const ECHOP_RAW_MAP: Record<string, CanonicalOrderStatus> = {
  placed: 'pending',
  received: 'pending',
  pending: 'pending',
  created: 'pending',
  initiated: 'pending',
  confirmed: 'approved',
  approved: 'approved',
  accepted: 'approved',
  assigned: 'approved',
  preparing: 'preparing',
  'in-progress': 'preparing',
  in_progress: 'preparing',
  active: 'preparing',
  ready: 'ready',
  ready_for_pickup: 'ready',
  'ready-for-pickup': 'ready',
  'picked-up': 'picked_up',
  picked_up: 'picked_up',
  pickedup: 'picked_up',
  'out-for-delivery': 'out_for_delivery',
  out_for_delivery: 'out_for_delivery',
  outfordelivery: 'out_for_delivery',
  'on-the-way': 'out_for_delivery',
  on_the_way: 'out_for_delivery',
  'in-transit': 'out_for_delivery',
  in_transit: 'out_for_delivery',
  shipping: 'out_for_delivery',
  dispatched: 'out_for_delivery',
  delivering: 'out_for_delivery',
  delivered: 'delivered',
  complete: 'delivered',
  completed: 'delivered',
  fulfilled: 'delivered',
  done: 'delivered',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  cancel: 'cancelled',
  failed: 'cancelled',
  rejected: 'cancelled',
  declined: 'cancelled',
  expired: 'cancelled',
  refunded: 'cancelled',
};

const EWASH_RAW_MAP: Record<string, CanonicalOrderStatus> = {
  scheduled: 'pending',
  placed: 'pending',
  pending: 'pending',
  created: 'pending',
  initiated: 'pending',
  received: 'pending',
  confirmed: 'approved',
  approved: 'approved',
  accepted: 'approved',
  assigned: 'approved',
  'picked-up': 'picked_up',
  picked_up: 'picked_up',
  pickedup: 'picked_up',
  processing: 'processing',
  'in-progress': 'processing',
  in_progress: 'processing',
  active: 'processing',
  preparing: 'processing',
  washing: 'processing',
  cleaning: 'processing',
  ready: 'processing',
  ready_for_pickup: 'processing',
  'ready-for-pickup': 'processing',
  'out-for-delivery': 'out_for_delivery',
  out_for_delivery: 'out_for_delivery',
  outfordelivery: 'out_for_delivery',
  'on-the-way': 'out_for_delivery',
  on_the_way: 'out_for_delivery',
  'in-transit': 'out_for_delivery',
  in_transit: 'out_for_delivery',
  shipping: 'out_for_delivery',
  dispatched: 'out_for_delivery',
  delivering: 'out_for_delivery',
  delivered: 'delivered',
  complete: 'delivered',
  completed: 'delivered',
  fulfilled: 'delivered',
  done: 'delivered',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  cancel: 'cancelled',
  failed: 'cancelled',
  rejected: 'cancelled',
  declined: 'cancelled',
  expired: 'cancelled',
  refunded: 'cancelled',
};

export function normalizeOrderStatus(
  raw: string | null | undefined,
  orderType: string,
): CanonicalOrderStatus {
  if (!raw) return 'pending';
  const key = String(raw).trim().toLowerCase().replace(/[\s_]+/g, '-');
  const underscore = key.replace(/-/g, '_');
  const map = orderType === 'ewash' ? EWASH_RAW_MAP : ECHOP_RAW_MAP;
  return map[key] ?? map[underscore] ?? 'pending';
}

export function orderTypeLabel(raw: string | null | undefined): string {
  switch (raw) {
    case 'echop':
      return 'E-Chop';
    case 'ewash':
      return 'E-Wash';
    default:
      return raw ?? 'Order';
  }
}

export function isSubscriptionOrder(
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  return metadata?.kind === 'subscription';
}
