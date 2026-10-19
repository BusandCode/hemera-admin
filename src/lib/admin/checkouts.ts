// Central record of an E-Chop payment and how it was split between restaurants.
// One payment (tx_ref) → one row in `checkouts` → one order per restaurant.

export type CheckoutOrder = {
  id: string;
  ref: string | null;
  restaurant: string;
  status: string | null;
  items: number;
  food_kobo: number;          // the restaurant's food (orders.total_kobo)
  commission_kobo: number;
  restaurant_gets_kobo: number; // orders.payout_kobo
  customer_share_kobo: number;  // the customer's payment for this restaurant (food + delivery + share of fees)
  has_partner: boolean;
};

export type CheckoutSplit = {
  checkout: {
    id: string;
    ref: string;
    tx_ref: string;
    status: string;
    paid_kobo: number;
    items_kobo: number;
    delivery_kobo: number;
    service_kobo: number;
    discount_kobo: number;
    adjust_kobo: number;
    commission_kobo: number;
    restaurants_kobo: number;
    platform_kobo: number;
    restaurant_count: number;
    commission_percent: number;
    created_at: string;
  } | null;
  orders: CheckoutOrder[];
  pending: { status: string; error: string | null } | null;
};

const n = (v: unknown) => Number(v ?? 0) || 0;

export async function getCheckoutSplit(db: any, txRef: string): Promise<CheckoutSplit> {
  const [checkoutRes, ordersRes, pendingRes] = await Promise.all([
    db.from('checkouts').select('*').eq('tx_ref', txRef).maybeSingle(),
    db
      .from('orders')
      .select('id, status, total_kobo, payout_kobo, vendor_id, metadata, created_at')
      .eq('metadata->>tx_ref', txRef)
      .order('created_at', { ascending: true }),
    db.from('pending_orders').select('status, error').eq('tx_ref', txRef).maybeSingle(),
  ]);

  const c = checkoutRes.error ? null : checkoutRes.data;
  const orders: CheckoutOrder[] = ((ordersRes.data ?? []) as any[]).map((o) => {
    const m = (o.metadata ?? {}) as Record<string, any>;
    const lines = Array.isArray(m.lines) ? m.lines : [];
    return {
      id: o.id,
      ref: m.ref ?? null,
      restaurant: String(m.store_name ?? m.title ?? 'Order'),
      status: o.status,
      items: lines.reduce((s: number, l: any) => s + (Number(l?.qty) || 1), 0),
      food_kobo: n(o.total_kobo),
      commission_kobo: Math.round(n(m.commission) * 100),
      restaurant_gets_kobo: o.payout_kobo == null ? n(o.total_kobo) : n(o.payout_kobo),
      customer_share_kobo: m.total != null ? Math.round(n(m.total) * 100) : n(o.total_kobo),
      has_partner: !!o.vendor_id,
    };
  });

  return {
    checkout: c
      ? {
          id: c.id,
          ref: c.ref,
          tx_ref: c.tx_ref,
          status: c.status,
          paid_kobo: n(c.paid_kobo),
          items_kobo: n(c.items_kobo),
          delivery_kobo: n(c.delivery_kobo),
          service_kobo: n(c.service_kobo),
          discount_kobo: n(c.discount_kobo),
          adjust_kobo: n(c.adjust_kobo),
          commission_kobo: n(c.commission_kobo),
          restaurants_kobo: n(c.restaurants_kobo),
          platform_kobo: n(c.platform_kobo),
          restaurant_count: n(c.restaurant_count),
          commission_percent: n(c.commission_percent),
          created_at: c.created_at,
        }
      : null,
    orders,
    pending: pendingRes.error || !pendingRes.data ? null : pendingRes.data,
  };
}
