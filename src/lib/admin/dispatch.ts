import { withContacts } from '@/lib/admin/order-contacts';

// Live dispatch board for the admin: E-Chop checkouts (one row per restaurant),
// E-Wash pickups, and alerts (timeouts, late kitchens, ready for dispatch, failed refunds).

const DEAD = new Set(['cancelled', 'canceled', 'cancel', 'rejected', 'refunded', 'failed', 'timed_out', 'cancelled_by_vendor']);

/** Same order of steps as the database (hemera_status_rank). -1 = cancelled/rejected/timed out. */
export function statusRank(type: string, status: string | null): number {
  const s = String(status ?? '').toLowerCase();
  if (DEAD.has(s)) return -1;
  if (type === 'echop') {
    if (['accepted', 'confirmed', 'approved'].includes(s)) return 1;
    if (['preparing', 'processing'].includes(s)) return 2;
    if (s === 'ready') return 3;
    if (['picked-up', 'picked_up', 'handed_over'].includes(s)) return 4;
    if (['out-for-delivery', 'out_for_delivery'].includes(s)) return 5;
    if (['delivered', 'completed'].includes(s)) return 6;
    return 0;
  }
  if (['accepted', 'confirmed', 'approved'].includes(s)) return 1;
  if (['picked-up', 'picked_up', 'pickup-received'].includes(s)) return 2;
  if (s === 'at_laundry') return 3;
  if (s === 'processing') return 4;
  if (['ready', 'ready-for-dispatch'].includes(s)) return 5;
  if (['out-for-delivery', 'out_for_delivery'].includes(s)) return 6;
  if (['delivered', 'completed'].includes(s)) return 7;
  return 0;
}

const ECHOP_LABELS = ['Waiting to accept', 'Accepted', 'Preparing', 'Ready', 'Handed to rider', 'Out for delivery', 'Delivered'];
const EWASH_LABELS = ['Waiting for a laundry', 'Accepted · collect from customer', 'Picked up by rider', 'At the laundry', 'Processing', 'Ready · deliver back', 'Out for delivery', 'Delivered'];

export function statusText(type: string, status: string | null): string {
  const s = String(status ?? '').toLowerCase();
  if (s === 'timed_out') return 'Timed out (refunded)';
  if (s === 'rejected' || s === 'cancelled_by_vendor') return 'Rejected (refunded)';
  const r = statusRank(type, status);
  if (r < 0) return 'Cancelled';
  return (type === 'echop' ? ECHOP_LABELS : EWASH_LABELS)[r] ?? String(status ?? '');
}

export type DispatchRestaurant = {
  id: string;
  ref: string | null;
  store: string;
  store_address: string | null;
  status: string | null;
  status_text: string;
  rank: number;
  items: string;
  created_at: string;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  handed_over_at: string | null;
  refund_status: string | null;
  accept_deadline: string;            // when it times out if not accepted
  prep_minutes: number | null;        // minutes since preparing/accepted (while not ready)
  late: boolean;
};

export type DispatchCheckout = {
  key: string;
  checkout_id: string | null;
  ref: string;
  customer: string | null;
  address: string | null;
  slot: string | null;
  created_at: string;
  stage: string;
  active: number;
  ready: number;
  handed: number;
  restaurants: DispatchRestaurant[];
  tx_ref: string | null;
};

export type DispatchWash = {
  id: string;
  ref: string | null;
  customer: string | null;
  address: string | null;
  area: string | null;
  slot: string | null;
  laundry: string | null;
  status: string | null;
  status_text: string;
  rank: number;
  created_at: string;
};

export type DispatchAlert = {
  id: string;
  kind: string;
  priority: string;
  title: string | null;
  body: string | null;
  order_id: string | null;
  created_at: string;
  seen_at: string | null;
};

export type DispatchBoard = {
  settings: { accept_minutes: number; prep_minutes: number };
  checkouts: DispatchCheckout[];
  wash: DispatchWash[];
  alerts: DispatchAlert[];
};

const lineSummary = (meta: any) =>
  (Array.isArray(meta?.lines) ? meta.lines : [])
    .map((l: any) => `${Number(l?.qty) || 1}× ${l?.name ?? 'Item'}`)
    .join(', ');

export async function getDispatchBoard(db: any): Promise<DispatchBoard> {
  const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
  const washSince = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString();

  const [settingsRes, chopRes, washRes, alertsRes] = await Promise.all([
    db.from('pricing_settings').select('key, value').in('key', ['echop_accept_minutes', 'echop_prep_minutes']),
    db
      .from('orders')
      .select('id, user_id, vendor_id, status, metadata, created_at, checkout_id, accepted_at, preparing_at, ready_at, handed_over_at, refund_status')
      .eq('order_type', 'echop')
      .gte('created_at', since)
      .order('created_at', { ascending: true })
      .limit(800),
    db
      .from('orders')
      .select('id, user_id, vendor_id, status, metadata, created_at')
      .eq('order_type', 'ewash')
      .gte('created_at', washSince)
      .order('created_at', { ascending: true })
      .limit(500),
    db
      .from('order_notifications')
      .select('id, kind, priority, title, body, order_id, created_at, seen_at')
      .eq('audience', 'admin')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  if (chopRes.error) throw new Error(chopRes.error.message);
  if (washRes.error) throw new Error(washRes.error.message);

  const setting = new Map(((settingsRes.data ?? []) as any[]).map((r) => [r.key, Number(r.value)]));
  const acceptMin = Number.isFinite(setting.get('echop_accept_minutes')) ? (setting.get('echop_accept_minutes') as number) : 12;
  const prepMin = Number.isFinite(setting.get('echop_prep_minutes')) ? (setting.get('echop_prep_minutes') as number) : 40;

  // Customer address / phone live in order_contacts (partners can't read them); add them back here.
  const chop = await withContacts(db, (chopRes.data ?? []) as any[]);
  const wash = (await withContacts(db, (washRes.data ?? []) as any[])).filter((o) => {
    const r = statusRank('ewash', o.status);
    return r >= 0 && r < 7 && !o.metadata?.kind;   // not finished, not a subscription purchase
  });

  // Names
  const userIds = [...new Set([...chop, ...wash].map((o) => o.user_id).filter(Boolean))];
  const vendorIds = [...new Set(wash.map((o) => o.vendor_id).filter(Boolean))];
  const storeIds = [...new Set(chop.map((o) => o.metadata?.store_id).filter(Boolean))];
  const checkoutIds = [...new Set(chop.map((o) => o.checkout_id).filter(Boolean))];
  const [profilesRes, vendorsRes, storesRes, checkoutsRes] = await Promise.all([
    userIds.length ? db.from('profiles').select('id, full_name').in('id', userIds) : { data: [] },
    vendorIds.length ? db.from('vendors').select('id, business_name').in('id', vendorIds) : { data: [] },
    storeIds.length ? db.from('stores').select('id, address').in('id', storeIds) : { data: [] },
    checkoutIds.length ? db.from('checkouts').select('id, ref, tx_ref, stage').in('id', checkoutIds) : { data: [] },
  ]);
  const nameBy = new Map(((profilesRes.data ?? []) as any[]).map((p) => [p.id, p.full_name]));
  const vendorBy = new Map(((vendorsRes.data ?? []) as any[]).map((v) => [v.id, v.business_name]));
  const storeAddr = new Map(((storesRes.data ?? []) as any[]).map((s) => [s.id, s.address]));
  const checkoutBy = new Map(((checkoutsRes.data ?? []) as any[]).map((c) => [c.id, c]));

  // E-Chop: group by checkout (older orders without one are their own group)
  const groups = new Map<string, any[]>();
  for (const o of chop) {
    const key = o.checkout_id ?? o.id;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  const now = Date.now();
  const checkouts: DispatchCheckout[] = [];
  for (const [key, list] of groups) {
    const ranks = list.map((o) => statusRank('echop', o.status));
    const active = ranks.filter((r) => r >= 0).length;
    const done = ranks.filter((r) => r >= 6).length;
    if (active === 0 || done === active) continue;           // finished or fully cancelled

    const first = list[0];
    const c = first.checkout_id ? checkoutBy.get(first.checkout_id) : null;
    checkouts.push({
      key,
      checkout_id: first.checkout_id ?? null,
      ref: c?.ref ?? first.metadata?.checkout_ref ?? first.metadata?.ref ?? first.id.slice(0, 8),
      customer: nameBy.get(first.user_id) ?? null,
      address: first.metadata?.address ?? null,
      slot: first.metadata?.slot ?? null,
      created_at: first.created_at,
      stage: c?.stage ?? '',
      active,
      ready: ranks.filter((r) => r >= 3).length,
      handed: ranks.filter((r) => r >= 4).length,
      tx_ref: c?.tx_ref ?? first.metadata?.tx_ref ?? null,
      restaurants: list.map((o) => {
        const rank = statusRank('echop', o.status);
        const start = o.preparing_at ?? o.accepted_at;
        const prepMins = rank >= 1 && rank <= 2 && start ? Math.floor((now - new Date(start).getTime()) / 60000) : null;
        const deadline = new Date(new Date(o.created_at).getTime() + acceptMin * 60000).toISOString();
        return {
          id: o.id,
          ref: o.metadata?.ref ?? null,
          store: o.metadata?.store_name ?? o.metadata?.title ?? 'Restaurant',
          store_address: storeAddr.get(o.metadata?.store_id) ?? null,
          status: o.status,
          status_text: statusText('echop', o.status),
          rank,
          items: lineSummary(o.metadata),
          created_at: o.created_at,
          accepted_at: o.accepted_at ?? null,
          preparing_at: o.preparing_at ?? null,
          ready_at: o.ready_at ?? null,
          handed_over_at: o.handed_over_at ?? null,
          refund_status: o.refund_status ?? null,
          accept_deadline: deadline,
          prep_minutes: prepMins,
          late: (rank === 0 && new Date(deadline).getTime() < now) || (prepMins != null && prepMins >= prepMin),
        };
      }),
    });
  }
  // Most urgent first: everything ready, then most ready, then oldest
  checkouts.sort((a, b) =>
    Number(b.ready === b.active) - Number(a.ready === a.active) ||
    b.ready / b.active - a.ready / a.active ||
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  return {
    settings: { accept_minutes: acceptMin, prep_minutes: prepMin },
    checkouts,
    wash: wash.map((o) => ({
      id: o.id,
      ref: o.metadata?.ref ?? null,
      customer: nameBy.get(o.user_id) ?? null,
      address: o.metadata?.address ?? null,
      area: [o.metadata?.lga, o.metadata?.state].filter(Boolean).join(', ') || null,
      slot: [o.metadata?.pickup_date, o.metadata?.slot].filter(Boolean).join(' · ') || null,
      laundry: o.vendor_id ? vendorBy.get(o.vendor_id) ?? 'Laundry' : null,
      status: o.status,
      status_text: statusText('ewash', o.status),
      rank: statusRank('ewash', o.status),
      created_at: o.created_at,
    })),
    alerts: ((alertsRes.data ?? []) as any[]) as DispatchAlert[],
  };
}
