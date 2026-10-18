import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    requireScopeOrThrow(admin, 'food');

    const db = adminClient();

    const [{ data: partners }, { data: categories }] = await Promise.all([
      db.from('partners').select('id, name, type').eq('type', 'echop').order('name'),
      db.from('menu_categories').select('id, title, partner_id').order('title'),
    ]);

    return NextResponse.json({
      partners: partners ?? [],
      categories: categories ?? [],
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[product options]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
