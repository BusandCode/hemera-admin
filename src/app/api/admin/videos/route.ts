import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { VIDEO_BUCKET, needsVideoUpdate, type AdminVideo } from '@/lib/admin/videos';

// Thrud videos with the restaurant and the meal they show. ?status=pending|approved|rejected|all
export async function GET(request: NextRequest) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.videos.view');
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') ?? 'pending';
    const search = (searchParams.get('search') ?? '').trim().toLowerCase();
    const sort = searchParams.get('sort') ?? 'newest';

    const db = adminClient();
    const { data, error } = await db
      .from('product_videos')
      .select('id, vendor_id, store_id, product_id, video_path, caption, duration_sec, status, reject_reason, like_count, comment_count, created_at, reviewed_at')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) return NextResponse.json({ error: needsVideoUpdate(error.message) }, { status: 500 });
    const all = (data ?? []) as any[];

    const uniq = (k: string) => [...new Set(all.map((v) => v[k]).filter(Boolean))];
    const [stores, vendors, products] = await Promise.all([
      uniq('store_id').length ? db.from('stores').select('id, name, logo_url').in('id', uniq('store_id')) : Promise.resolve({ data: [] }),
      uniq('vendor_id').length ? db.from('vendors').select('id, business_name').in('id', uniq('vendor_id')) : Promise.resolve({ data: [] }),
      uniq('product_id').length ? db.from('products').select('id, name, price_kobo, image_url').in('id', uniq('product_id')) : Promise.resolve({ data: [] }),
    ]);
    const by = (rows: any) => new Map(((rows?.data ?? []) as any[]).map((r) => [r.id, r]));
    const sBy = by(stores), vBy = by(vendors), pBy = by(products);

    const counts: Record<string, number> = { all: all.length, pending: 0, approved: 0, rejected: 0 };
    for (const v of all) counts[v.status] = (counts[v.status] ?? 0) + 1;

    const rows: AdminVideo[] = all
      .filter((v) => status === 'all' || v.status === status)
      .map((v) => ({
        id: v.id,
        status: v.status,
        caption: v.caption,
        duration_sec: v.duration_sec == null ? null : Number(v.duration_sec),
        reject_reason: v.reject_reason,
        like_count: v.like_count ?? 0,
        comment_count: v.comment_count ?? 0,
        created_at: v.created_at,
        reviewed_at: v.reviewed_at,
        video_path: v.video_path,
        video_url: db.storage.from(VIDEO_BUCKET).getPublicUrl(v.video_path).data.publicUrl,
        vendor_id: v.vendor_id,
        store: sBy.get(v.store_id) ?? null,
        partner: vBy.get(v.vendor_id) ?? null,
        product: pBy.get(v.product_id) ? { ...pBy.get(v.product_id), price_kobo: Number(pBy.get(v.product_id).price_kobo ?? 0) } : null,
      }))
      .filter((v) => !search || [v.store?.name, v.partner?.business_name, v.product?.name, v.caption]
        .some((x) => String(x ?? '').toLowerCase().includes(search)));

    // Most liked / most commented on request; otherwise oldest first while reviewing, so nothing waits too long.
    if (sort === 'likes') rows.sort((a, b) => b.like_count - a.like_count || b.created_at.localeCompare(a.created_at));
    else if (sort === 'comments') rows.sort((a, b) => b.comment_count - a.comment_count || b.created_at.localeCompare(a.created_at));
    else if (status === 'pending') rows.reverse();
    return NextResponse.json({ rows, counts });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[videos list]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
