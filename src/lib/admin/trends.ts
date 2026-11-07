// Hemera Trend — shared types (admin site).
export type TrendKind = 'restaurants' | 'products' | 'liked' | 'commented';

export const TREND_TABS: { key: TrendKind; label: string; hint: string }[] = [
  { key: 'restaurants', label: 'Most ordered restaurants', hint: 'E-Chop orders per restaurant (cancelled and rejected orders not counted).' },
  { key: 'products', label: 'Best selling food', hint: 'Plates sold per meal, from E-Chop orders.' },
  { key: 'liked', label: 'Most liked', hint: 'Thrud videos with the most likes in this period.' },
  { key: 'commented', label: 'Most commented', hint: 'Thrud videos with the most comments and replies in this period.' },
];

export const TREND_PERIODS: { days: number; label: string }[] = [
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
  { days: 0, label: 'All time' },
];

export type TrendRow = {
  id: string;
  name: string;
  image?: string | null;
  // restaurants
  vendor_id?: string | null; state?: string | null; lga?: string | null;
  orders?: number; items?: number; food_kobo?: number; delivered?: number; last_order?: string | null;
  // food
  store_name?: string | null; price_kobo?: number | null; sold?: number; sales_kobo?: number; last_sold?: string | null; has_video?: boolean;
  // videos
  product_id?: string | null; status?: string; likes?: number; comments?: number;
  total_likes?: number; total_comments?: number; last_like?: string | null; last_comment?: string | null; created_at?: string;
};

export type TrendActivity = {
  id: string;
  product_id?: string | null;
  ref?: string | null;
  name: string;
  store_name?: string | null;
  who?: string | null;
  body?: string | null;
  items?: number; qty?: number; amount_kobo?: number; status?: string;
  created_at: string;
};

export type TrendData = {
  kind: TrendKind;
  days: number;
  rows: TrendRow[];
  activity: TrendActivity[];
  totals: Record<string, number>;
};
