import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { FOOD_CATEGORIES } from '@/lib/admin/food-categories';

// Choices for the product form: E-Chop stores (not deleted) and the food categories.
export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['echop.products.view', 'echop.products.create', 'echop.products.edit']);

    const db = adminClient();
    const { data: stores, error } = await db
      .from('stores')
      .select('id, name, status')
      .is('deleted_at', null)
      .order('name');
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({
      stores: stores ?? [],
      categories: FOOD_CATEGORIES,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product options]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
