// Our Products (Hemera's own shop): shared shapes for admin API routes and pages.
export type ShopProduct = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price_kobo: number;
  image_url: string | null;
  in_stock: boolean;
  stock_qty: number | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type ShopOrderStatus = 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

export type ShopOrder = {
  id: string;
  ref: string;
  user_id: string;
  status: ShopOrderStatus;
  items: { id: string; name: string; price_kobo: number; qty: number; image_url: string | null }[];
  item_count: number;
  subtotal_kobo: number;
  delivery_fee_kobo: number;
  total_kobo: number;
  address: string;
  phone: string | null;
  notes: string | null;
  payment_ref: string | null;
  status_note: string | null;
  refunded_kobo: number;
  created_at: string;
  updated_at: string;
  processing_at?: string | null;
  shipped_at?: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  customer?: { name: string | null; email: string | null; phone: string | null };
};

export const SHOP_STATUS_LABEL: Record<ShopOrderStatus, string> = {
  paid: 'New (paid)',
  processing: 'Preparing',
  shipped: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Which status an order can move to next. Cancelled is final (the customer is refunded once). */
export const SHOP_NEXT: Record<ShopOrderStatus, ShopOrderStatus[]> = {
  paid: ['processing', 'shipped', 'delivered', 'cancelled'],
  processing: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/** Validates admin input for a product. Returns the row to save, or an error. */
export function shopProductInput(body: any, partial = false): { row?: Record<string, any>; error?: string } {
  const row: Record<string, any> = {};
  const has = (k: string) => body && Object.prototype.hasOwnProperty.call(body, k);
  if (!partial || has('name')) {
    const name = String(body?.name ?? '').trim();
    if (name.length < 2 || name.length > 80) return { error: 'Name must be 2–80 characters.' };
    row.name = name;
  }
  if (has('description')) {
    const d = String(body.description ?? '').trim();
    if (d.length > 500) return { error: 'Description must be 500 characters or less.' };
    row.description = d || null;
  }
  if (has('category')) row.category = String(body.category ?? '').trim() || null;
  if (!partial || has('price')) {
    const price = Number(body?.price);
    if (!Number.isFinite(price) || price <= 0) return { error: 'Enter a price in naira (more than 0).' };
    row.price_kobo = Math.round(price * 100);
  }
  if (has('image_url')) row.image_url = String(body.image_url ?? '').trim() || null;
  if (has('in_stock')) row.in_stock = !!body.in_stock;
  if (has('stock_qty')) {
    if (body.stock_qty === null || body.stock_qty === '') row.stock_qty = null;
    else {
      const q = Number(body.stock_qty);
      if (!Number.isInteger(q) || q < 0) return { error: 'Stock must be a whole number (or empty for unlimited).' };
      row.stock_qty = q;
      if (q === 0) row.in_stock = false;
    }
  }
  if (has('is_active')) row.is_active = !!body.is_active;
  if (has('sort_order')) row.sort_order = Math.trunc(Number(body.sort_order) || 0);
  return { row };
}

export const needsShopUpdate = (msg: string) =>
  /shop_products|shop_orders|does not exist/.test(msg)
    ? 'Run the latest database update (hemera_our_products.sql) first.'
    : msg;
