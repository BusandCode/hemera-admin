import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';

// Uploads a product photo to the public "shop-images" bucket and returns its link.
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export async function POST(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, ['shop.products.create', 'shop.products.edit']);
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return NextResponse.json({ error: 'Choose a photo.' }, { status: 400 });
    const f = file as File;
    const ext = TYPES[f.type];
    if (!ext) return NextResponse.json({ error: 'Use a JPG, PNG or WebP photo.' }, { status: 400 });
    if (f.size > MAX_BYTES) return NextResponse.json({ error: 'The photo must be 5 MB or smaller.' }, { status: 400 });
    const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const db = adminClient();
    const { error } = await db.storage.from('shop-images').upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
    if (error) {
      return NextResponse.json(
        { error: /bucket/i.test(error.message) ? 'Run the latest database update (hemera_our_products.sql) first.' : error.message },
        { status: 500 },
      );
    }
    const { data } = db.storage.from('shop-images').getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[shop upload]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
