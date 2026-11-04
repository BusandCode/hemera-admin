import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requirePermission } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { VIDEO_BUCKET, needsVideoUpdate } from '@/lib/admin/videos';

// Approve / reject a Thrud video: { action: 'approve' | 'reject', reason }
// The restaurant gets a notification (database trigger). Rejecting needs a reason they can act on.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.videos.approve');
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { action?: string; reason?: string };
    const action = String(body?.action ?? '');
    const reason = String(body?.reason ?? '').trim().slice(0, 300);
    if (!['approve', 'reject'].includes(action)) return NextResponse.json({ error: 'Choose approve or reject.' }, { status: 400 });
    if (action === 'reject' && reason.length < 3) {
      return NextResponse.json({ error: 'Give a reason (the restaurant sees it).' }, { status: 400 });
    }
    const db = adminClient();
    const { data: v, error: getErr } = await db.from('product_videos').select('id, status, vendor_id, product_id').eq('id', id).maybeSingle();
    if (getErr) return NextResponse.json({ error: needsVideoUpdate(getErr.message) }, { status: 500 });
    if (!v) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    const next = action === 'approve' ? 'approved' : 'rejected';
    if ((v as any).status === next) return NextResponse.json({ ok: true });

    const { error } = await db
      .from('product_videos')
      .update({ status: next, reject_reason: next === 'rejected' ? reason : null })
      .eq('id', id);
    if (error) return NextResponse.json({ error: needsVideoUpdate(error.message) }, { status: 409 });

    await writeAudit({
      admin: admin!,
      action: `video.${next === 'approved' ? 'approve' : 'reject'}`,
      targetType: 'video',
      targetId: id,
      meta: { from: (v as any).status, vendor_id: (v as any).vendor_id, product_id: (v as any).product_id, reason: reason || undefined },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[video review]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

// Delete a video for good (the file too). Likes and comments go with it.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requirePermission(admin, 'echop.videos.delete');
    const { id } = await params;
    const db = adminClient();
    const { data: v } = await db.from('product_videos').select('id, video_path, vendor_id, status').eq('id', id).maybeSingle();
    if (!v) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    const { error } = await db.from('product_videos').delete().eq('id', id);
    if (error) return NextResponse.json({ error: needsVideoUpdate(error.message) }, { status: 500 });
    await db.storage.from(VIDEO_BUCKET).remove([(v as any).video_path]);
    await writeAudit({
      admin: admin!, action: 'video.delete', targetType: 'video', targetId: id,
      meta: { vendor_id: (v as any).vendor_id, status: (v as any).status }, request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[video delete]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
