// The status steps admin can set, per order type, and how they are named.
// E-Chop and E-Wash have different steps, so the order page only shows the ones that fit the order.
import { ORDER_STATUS_LABELS } from '@/lib/orders/status';

export type OrderKind = 'echop' | 'ewash';

export const ADMIN_STEPS: Record<OrderKind, string[]> = {
  echop: ['pending', 'approved', 'preparing', 'ready', 'picked_up', 'out_for_delivery', 'delivered', 'cancelled'],
  ewash: ['pending', 'approved', 'picked_up', 'at_laundry', 'processing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'],
};

const FALLBACK_LABELS: Record<string, string> = {
  pending: 'Pending',
  approved: 'Accepted',
  preparing: 'Preparing',
  processing: 'Processing',
  at_laundry: 'At laundry',
  ready: 'Ready',
  picked_up: 'Picked up',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

// Other names the apps use for the same step.
const ALIASES: Record<string, string> = {
  placed: 'pending', received: 'pending', scheduled: 'pending', new: 'pending',
  accepted: 'approved', confirmed: 'approved',
  handed_over: 'picked_up', pickup_received: 'picked_up',
  ready_for_dispatch: 'ready',
  completed: 'delivered',
  canceled: 'cancelled', rejected: 'cancelled',
};

export function kindOf(orderType: string | null | undefined): OrderKind {
  return orderType === 'ewash' ? 'ewash' : 'echop';
}

export function stepsFor(orderType: string | null | undefined): string[] {
  return ADMIN_STEPS[kindOf(orderType)];
}

export function stepLabel(step: string): string {
  return (ORDER_STATUS_LABELS as Record<string, string | undefined>)[step] ?? FALLBACK_LABELS[step] ?? step;
}

/** Turns what was sent ("Picked-up", "accepted", "processing" for food…) into a step for this order type, or null. */
export function normalizeStep(kind: OrderKind, input: unknown): string | null {
  let s = String(input ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  s = ALIASES[s] ?? s;
  if (kind === 'echop' && s === 'processing') s = 'preparing';
  if (kind === 'ewash' && s === 'preparing') s = 'processing';
  return ADMIN_STEPS[kind].includes(s) ? s : null;
}
