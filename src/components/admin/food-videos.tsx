'use client';

// Thrud videos on the Food screens: a "Video" tag in the Food list, the video player on Food Requests,
// and the full video cards (play, approve / reject / delete) on a food's page.
import { useMemo } from 'react';
import { Play } from 'lucide-react';
import { VideoCard } from '@/components/admin/thrud-video-card';
import { VIDEO_STATUS_LABEL, type AdminVideo } from '@/lib/admin/videos';
import { useVideos } from '@/lib/queries/videos';

/** All Thrud videos grouped by food (newest first). Empty if the admin can't see videos. */
export function useFoodVideoMap(): Map<string, AdminVideo[]> {
  const { data } = useVideos({ status: 'all', search: '' });
  return useMemo(() => {
    const m = new Map<string, AdminVideo[]>();
    for (const v of data?.rows ?? []) {
      const id = v.product?.id;
      if (!id) continue;
      const list = m.get(id) ?? [];
      list.push(v);
      m.set(id, list);
    }
    for (const list of m.values()) list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return m;
  }, [data]);
}

const TAG: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
};

/** Small tag for the Food list: "▶ Video · Live / Waiting / Rejected". */
export function FoodVideoTag({ videos }: { videos?: AdminVideo[] }) {
  const v = videos?.[0];
  if (!v) return null;
  return (
    <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${TAG[v.status] ?? TAG.pending}`}>
      <Play className="h-3 w-3" /> Video · {VIDEO_STATUS_LABEL[v.status] ?? v.status}
    </span>
  );
}

/** The newest video of a food, playable, in place of its picture (Food Requests cards). */
export function FoodVideoPlayer({ videos, poster, className = 'h-44 w-full' }: { videos?: AdminVideo[]; poster?: string | null; className?: string }) {
  const v = videos?.[0];
  if (!v) return null;
  return (
    <div className="relative bg-black">
      <video src={v.video_url} controls playsInline preload="metadata" poster={poster ?? v.product?.image_url ?? undefined}
        className={`${className} object-contain`} />
      <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${TAG[v.status] ?? TAG.pending}`}>
        Thrud video · {VIDEO_STATUS_LABEL[v.status] ?? v.status}
      </span>
    </div>
  );
}

/** Food page: every Thrud video of this food, with Approve / Reject / Delete. */
export function FoodVideos({ productId }: { productId: string }) {
  const map = useFoodVideoMap();
  const videos = map.get(productId) ?? [];
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-6">
      <p className="text-xs uppercase tracking-wider text-neutral-500">Thrud videos</p>
      {videos.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">No video for this food yet. Partners add one when they add or edit the meal.</p>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {videos.map((v) => <VideoCard key={v.id} video={v} />)}
        </div>
      )}
    </div>
  );
}
