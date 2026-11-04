// Thrud videos: short (≤15 s) meal videos uploaded by E-Chop restaurants. Nothing shows to customers until approved.
export type VideoStatus = 'pending' | 'approved' | 'rejected';

export type AdminVideo = {
  id: string;
  status: VideoStatus;
  caption: string | null;
  duration_sec: number | null;
  reject_reason: string | null;
  like_count: number;
  comment_count: number;
  created_at: string;
  reviewed_at: string | null;
  video_url: string;
  video_path: string;
  vendor_id: string;
  store: { id: string; name: string; logo_url: string | null } | null;
  partner: { id: string; business_name: string | null } | null;
  product: { id: string; name: string; price_kobo: number; image_url: string | null } | null;
};

export const VIDEO_STATUS_LABEL: Record<VideoStatus, string> = {
  pending: 'Waiting for review',
  approved: 'Live on Thrud',
  rejected: 'Rejected',
};

export const VIDEO_BUCKET = 'product-videos';

export type VideoSort = 'newest' | 'likes' | 'comments';

export type TopVideo = { id: string; store_name: string | null; product_name: string | null; like_count: number; comment_count: number; created_at: string };
export type TopRestaurant = { store_id: string; store_name: string | null; videos: number; likes: number; comments: number; followers: number };
export type ThrudStats = {
  live_videos: number; pending_videos: number; total_likes: number; total_comments: number;
  most_liked: TopVideo[]; most_commented: TopVideo[]; top_restaurants: TopRestaurant[];
};

/** Friendly message when the Thrud SQL hasn't been run yet. */
export function needsVideoUpdate(message: string | undefined | null): string {
  const m = String(message ?? '');
  if (/product_videos|relation .* does not exist|schema cache/i.test(m)) {
    return 'Thrud is not set up in the database yet. Run hemera_thrud_videos.sql in Supabase.';
  }
  return m || 'Something went wrong.';
}
