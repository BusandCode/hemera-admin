'use client';

// Thrud videos — short meal videos (≤15 s) uploaded by E-Chop restaurants.
// Nothing shows to customers until it's approved here. Rejecting needs a reason (the restaurant sees it).
import { useState } from 'react';
import Link from 'next/link';
import { Check, Heart, MessageCircle, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira, formatDateTime } from '@/lib/utils';
import { VIDEO_STATUS_LABEL, type AdminVideo, type VideoStatus } from '@/lib/admin/videos';
import { useDeleteVideo, useReviewVideo, useVideos } from '@/lib/queries/videos';

const TABS: { key: 'all' | VideoStatus; label: string }[] = [
  { key: 'pending', label: 'Waiting for review' },
  { key: 'approved', label: 'Live' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
];

const PILL: Record<VideoStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
};

export default function ThrudVideosPage() {
  const [status, setStatus] = useState<'all' | VideoStatus>('pending');
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = useVideos({ status, search });
  const rows = data?.rows ?? [];
  const counts = data?.counts ?? {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Thrud Videos</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Meal videos from E-Chop restaurants (max 15 seconds). Customers only see a video after you approve it.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setStatus(t.key)}
              className={status === t.key
                ? 'whitespace-nowrap rounded-md bg-[#E23A2E] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'}>
              {t.label} <span className="ml-1 opacity-70">{counts[t.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by restaurant, meal or caption"
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-neutral-400" />
        </div>
      </div>

      {isLoading && <p className="text-sm text-neutral-500">Loading…</p>}
      {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}
      {!isLoading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
          {status === 'pending' ? 'No videos waiting for review.' : 'No videos here.'}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((v) => <VideoCard key={v.id} video={v} />)}
      </div>
    </div>
  );
}

function VideoCard({ video: v }: { video: AdminVideo }) {
  const review = useReviewVideo();
  const del = useDeleteVideo();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const busy = review.isPending || del.isPending;

  async function approve() {
    try {
      await review.mutateAsync({ id: v.id, action: 'approve' });
      toast.success(`Approved. “${v.product?.name ?? 'Video'}” is now live on Thrud.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not approve.'); }
  }
  async function reject() {
    try {
      await review.mutateAsync({ id: v.id, action: 'reject', reason: reason.trim() });
      toast.success('Rejected. The restaurant has been told why.');
      setRejecting(false); setReason('');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not reject.'); }
  }
  async function remove() {
    const ok = await confirmDialog({
      title: 'Delete this video?',
      description: 'The video file, its likes and comments are removed for good. The restaurant can upload a new one.',
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await del.mutateAsync(v.id);
      toast.success('Video deleted.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not delete.'); }
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white">
      <div className="relative aspect-[9/16] max-h-[460px] bg-black">
        <video src={v.video_url} controls playsInline preload="metadata" poster={v.product?.image_url ?? undefined}
          className="h-full w-full object-contain" />
        <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${PILL[v.status]}`}>
          {VIDEO_STATUS_LABEL[v.status]}
        </span>
        {v.duration_sec != null && (
          <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">{Math.round(v.duration_sec)}s</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4 text-sm">
        <div className="flex items-center gap-3">
          {v.product?.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.product.image_url} alt="" className="h-10 w-10 rounded-lg object-cover" />
          ) : <div className="h-10 w-10 rounded-lg bg-neutral-100" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-neutral-900">{v.product?.name ?? 'Product removed'}</p>
            <p className="text-xs text-neutral-500">{v.product ? formatNaira(v.product.price_kobo) : '—'}</p>
          </div>
        </div>

        <div className="text-xs text-neutral-600">
          <span className="text-neutral-500">Restaurant: </span>
          <Link href={`/admin/partners/echop/${v.vendor_id}`} className="font-medium text-[#E23A2E] hover:underline">
            {v.store?.name ?? v.partner?.business_name ?? 'Restaurant'}
          </Link>
        </div>

        {v.caption && <p className="rounded-lg bg-neutral-50 px-3 py-2 text-neutral-800">“{v.caption}”</p>}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
          <span>Uploaded {formatDateTime(v.created_at)}</span>
          {v.reviewed_at && <span>Reviewed {formatDateTime(v.reviewed_at)}</span>}
          {v.status === 'approved' && (
            <span className="flex items-center gap-3 text-neutral-700">
              <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" />{v.like_count}</span>
              <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />{v.comment_count}</span>
            </span>
          )}
        </div>

        {v.status === 'rejected' && v.reject_reason && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">Reason: {v.reject_reason}</p>
        )}

        <div className="mt-auto flex flex-wrap gap-2 border-t border-neutral-100 pt-3">
          {v.status !== 'approved' && (
            <button type="button" disabled={busy} onClick={approve}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
              <Check className="h-3.5 w-3.5" /> Approve
            </button>
          )}
          {v.status !== 'rejected' && !rejecting && (
            <button type="button" disabled={busy} onClick={() => setRejecting(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
              <X className="h-3.5 w-3.5" /> {v.status === 'approved' ? 'Take down' : 'Reject'}
            </button>
          )}
          <button type="button" disabled={busy} onClick={remove}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-50 disabled:opacity-50">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>

        {rejecting && (
          <div className="rounded-lg bg-red-50 p-3">
            <textarea autoFocus rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (the restaurant sees it), e.g. Video is blurry / doesn't show the meal"
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-400" />
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={busy || reason.trim().length < 3} onClick={reject}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50">
                {v.status === 'approved' ? 'Take down video' : 'Reject video'}
              </button>
              <button type="button" onClick={() => { setRejecting(false); setReason(''); }}
                className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-600">Back</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
