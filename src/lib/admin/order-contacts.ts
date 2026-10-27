// Customer contact details (address, email, phone) are kept in `order_contacts`, not in
// orders.metadata, so partners can't read them. Admin pages (server key) merge them back in.
export async function withContacts<T extends { id: string; metadata?: any }>(db: any, orders: T[]): Promise<T[]> {
  const ids = orders.map((o) => o.id).filter(Boolean);
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from('order_contacts')
      .select('order_id, details')
      .in('order_id', ids.slice(i, i + 200));
    if (error || !data) return orders; // table not there yet: nothing to merge
    const byId = new Map((data as any[]).map((r) => [r.order_id, r.details ?? {}]));
    for (const o of orders) {
      const d = byId.get(o.id);
      if (d) o.metadata = { ...(o.metadata ?? {}), ...d };
    }
  }
  return orders;
}

/** One order's contact details ({} if none). */
export async function contactFor(db: any, orderId: string): Promise<Record<string, unknown>> {
  const { data } = await db.from('order_contacts').select('details').eq('order_id', orderId).maybeSingle();
  return ((data as any)?.details ?? {}) as Record<string, unknown>;
}
