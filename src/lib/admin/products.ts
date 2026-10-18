import { isFoodCategory } from './food-categories';

// E-Chop products: the `products` table that partners manage in Hemera Business and
// customers order from. Prices are stored in kobo; the API speaks naira.

export const PRODUCT_COLUMNS =
  'id, store_id, name, description, category, price_kobo, in_stock, image_url, eta_minutes, created_at';

export type ProductDbRow = {
  id: string;
  store_id: string;
  name: string;
  description: string | null;
  category: string | null;
  price_kobo: number | null;
  in_stock: boolean;
  image_url: string | null;
  eta_minutes: number | null;
  created_at: string;
};

export function toApiProduct(r: ProductDbRow, storeName: string | null) {
  return {
    id: r.id,
    store_id: r.store_id,
    store_name: storeName,
    name: r.name,
    description: r.description,
    category: r.category,
    price: Math.round(Number(r.price_kobo ?? 0) / 100),
    in_stock: !!r.in_stock,
    image_url: r.image_url,
    eta_minutes: r.eta_minutes,
    created_at: r.created_at,
  };
}

/** Validates the body sent by the product form. Returns the row to save, or an error. */
export function productInput(body: any): { row?: Record<string, unknown>; error?: string } {
  const name = String(body?.name ?? '').trim();
  const price = Number(body?.price);
  const eta = body?.eta_minutes == null || body.eta_minutes === '' ? null : Number(body.eta_minutes);
  if (!body?.store_id) return { error: 'Choose a store.' };
  if (!name) return { error: 'Enter a product name.' };
  if (!isFoodCategory(body?.category)) return { error: 'Choose a category from the list.' };
  if (!Number.isFinite(price) || price <= 0) return { error: 'Enter a price greater than zero.' };
  if (eta != null && (!Number.isInteger(eta) || eta < 1 || eta > 240)) {
    return { error: 'Preparation time must be between 1 and 240 minutes.' };
  }
  return {
    row: {
      store_id: body.store_id,
      name,
      description: String(body?.description ?? '').trim() || null,
      category: body.category,
      price_kobo: Math.round(price * 100),
      in_stock: body?.in_stock !== false,
      image_url: String(body?.image_url ?? '').trim() || null,
      eta_minutes: eta,
    },
  };
}
