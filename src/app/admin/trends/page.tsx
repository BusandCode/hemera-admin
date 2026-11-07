'use client';

// Hemera Trend — what's hot: most ordered restaurants, best selling food, most liked and most
// commented Thrud videos. Each tab has its ranking and the latest records behind it.
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Flame, Heart, MessageCircle, Store, TrendingUp, UtensilsCrossed } from 'lucide-react';
import { formatNaira } from '@/lib/utils';
import { TREND_PERIODS, TREND_TABS, type TrendActivity, type TrendData, type TrendKind, type TrendRow } from '@/lib/admin/trends';

async function getTrend(kind: TrendKind, days: number): Promise<TrendData> {
  const res = await fetch(`/api/admin/trends?kind=${kind}&days=${days}`, { credentials: 'same-origin', cache: 'no-store' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? 'Could not load Hemera Trend.');
  return body as TrendData;
}

const ICONS: Record<TrendKind, React.ComponentType<{ className?: string }>> = {
  restaurants: Store, products: UtensilsCrossed, liked: Heart, commented: MessageCircle,
};

function when(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function TrendsPage() {
  const [kind, setKind] = useState<TrendKind>('restaurants');
  const [days, setDays] = useState(30);
  const { data, isLoading, error } = useQuery({
    queryKey: ['trends', kind, days],
    queryFn: () => getTrend(kind, days),
    refetchInterval: 60_000,
  });
  const tab = TREND_TABS.find((t) => t.key === kind)!;
  const rows = data?.rows ?? [];
  const activity = data?.activity ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-neutral-900">
            <TrendingUp className="h-6 w-6 text-[#E23A2E]" /> Hemera Trend
          </h1>
          <p className="mt-1 text-sm text-neutral-500">What customers order, like and talk about the most.</p>
        </div>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 outline-none focus:border-neutral-400">
          {TREND_PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}
        </select>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {TREND_TABS.map((t) => {
          const Icon = ICONS[t.key];
          return (
            <button key={t.key} onClick={() => setKind(t.key)}
              className={kind === t.key
                ? 'flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#E23A2E] px-3 py-1.5 text-xs font-medium text-white'
                : 'flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'}>
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-neutral-500">{tab.hint}</p>

      {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}
      {data && <Totals kind={kind} totals={data.totals} count={rows.length} />}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white xl:col-span-2">
          <div className="border-b border-neutral-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">Ranking</div>
          {isLoading ? <p className="p-6 text-sm text-neutral-500">Loading…</p>
            : rows.length === 0 ? <p className="p-6 text-sm text-neutral-500">Nothing in this period yet.</p>
            : <Ranking kind={kind} rows={rows} />}
        </div>
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <div className="border-b border-neutral-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">Latest activity</div>
          {isLoading ? <p className="p-6 text-sm text-neutral-500">Loading…</p>
            : activity.length === 0 ? <p className="p-6 text-sm text-neutral-500">No records in this period.</p>
            : <ul className="max-h-[640px] divide-y divide-neutral-100 overflow-y-auto">{activity.map((a, i) => <ActivityItem key={`${a.id}-${i}`} kind={kind} a={a} />)}</ul>}
        </div>
      </div>
    </div>
  );
}

function Totals({ kind, totals, count }: { kind: TrendKind; totals: Record<string, number>; count: number }) {
  const cards: { label: string; value: string }[] =
    kind === 'restaurants' ? [
      { label: 'Orders', value: String(totals.orders ?? 0) },
      { label: 'Food sold', value: formatNaira(Number(totals.food_kobo ?? 0)) },
      { label: 'Restaurants with orders', value: String(count) },
    ] : kind === 'products' ? [
      { label: 'Plates sold', value: String(totals.sold ?? 0) },
      { label: 'Food sales', value: formatNaira(Number(totals.sales_kobo ?? 0)) },
      { label: 'Meals sold', value: String(count) },
    ] : kind === 'liked' ? [
      { label: 'Likes', value: String(totals.likes ?? 0) },
      { label: 'Videos liked', value: String(count) },
    ] : [
      { label: 'Comments & replies', value: String(totals.comments ?? 0) },
      { label: 'Videos with comments', value: String(count) },
    ];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-xs text-neutral-500">{c.label}</p>
          <p className="mt-1 text-xl font-semibold text-neutral-900">{c.value}</p>
        </div>
      ))}
    </div>
  );
}

function Thumb({ src, name }: { src?: string | null; name: string }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
    : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-sm font-semibold text-neutral-500">{name?.[0]?.toUpperCase() ?? '?'}</div>;
}

function Ranking({ kind, rows }: { kind: TrendKind; rows: TrendRow[] }) {
  const head = kind === 'restaurants' ? ['Orders', 'Plates', 'Food sold', 'Last order']
    : kind === 'products' ? ['Sold', 'Orders', 'Sales', 'Last sold']
    : kind === 'liked' ? ['Likes', 'All likes', 'Comments', 'Last like']
    : ['Comments', 'All comments', 'Likes', 'Last comment'];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
          <tr>
            <th className="px-4 py-2 font-medium">#</th>
            <th className="px-4 py-2 font-medium">{kind === 'restaurants' ? 'Restaurant' : kind === 'products' ? 'Food' : 'Video'}</th>
            {head.map((h) => <th key={h} className="whitespace-nowrap px-4 py-2 text-right font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {rows.map((r, i) => {
            const href = kind === 'restaurants' ? (r.vendor_id ? `/admin/partners/echop/${r.vendor_id}` : null)
              : kind === 'products' ? `/admin/products/${r.id}`
              : r.product_id ? `/admin/products/${r.product_id}` : null;
            const sub = kind === 'restaurants' ? [r.lga, r.state].filter(Boolean).join(', ') : r.store_name ?? '';
            const cells = kind === 'restaurants' ? [r.orders, r.items, formatNaira(Number(r.food_kobo ?? 0)), when(r.last_order)]
              : kind === 'products' ? [r.sold, r.orders, formatNaira(Number(r.sales_kobo ?? 0)), when(r.last_sold)]
              : kind === 'liked' ? [r.likes, r.total_likes, r.total_comments, when(r.last_like)]
              : [r.comments, r.total_comments, r.total_likes, when(r.last_comment)];
            return (
              <tr key={r.id} className="hover:bg-neutral-50">
                <td className="px-4 py-3 text-neutral-500">
                  {i < 3 ? <span className="inline-flex items-center gap-0.5 font-semibold text-[#E23A2E]"><Flame className="h-3.5 w-3.5" />{i + 1}</span> : i + 1}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Thumb src={r.image} name={r.name} />
                    <div className="min-w-0">
                      {href ? <Link href={href} className="font-medium text-neutral-900 hover:underline">{r.name}</Link>
                        : <span className="font-medium text-neutral-900">{r.name}</span>}
                      {!!sub && <p className="truncate text-xs text-neutral-500">{sub}</p>}
                      {kind === 'products' && r.has_video && <p className="text-[11px] font-medium text-[#E23A2E]">Has a Thrud video</p>}
                      {(kind === 'liked' || kind === 'commented') && r.status && r.status !== 'approved' && (
                        <p className="text-[11px] font-medium text-amber-600">{r.status === 'pending' ? 'Waiting for review' : 'Rejected'}</p>
                      )}
                    </div>
                  </div>
                </td>
                {cells.map((c, j) => <td key={j} className="whitespace-nowrap px-4 py-3 text-right text-neutral-700">{c ?? 0}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ActivityItem({ kind, a }: { kind: TrendKind; a: TrendActivity }) {
  const line = kind === 'restaurants' ? `${a.name} · ${a.items ?? 0} plate${a.items === 1 ? '' : 's'}`
    : kind === 'products' ? `${a.qty ?? 1}× ${a.name}${a.store_name ? ` · ${a.store_name}` : ''}`
    : `${a.who ?? 'Customer'} ${kind === 'liked' ? 'liked' : 'commented on'} ${a.name}${a.store_name ? ` (${a.store_name})` : ''}`;
  const href = kind === 'restaurants' ? `/admin/orders/${a.id}` : a.product_id ? `/admin/products/${a.product_id}` : null;
  return (
    <li className="px-4 py-3 text-sm">
      {href ? <Link href={href} className="text-neutral-900 hover:underline">{line}</Link> : <span className="text-neutral-900">{line}</span>}
      {kind === 'commented' && a.body && <p className="mt-0.5 line-clamp-2 text-xs text-neutral-600">“{a.body}”</p>}
      <p className="mt-0.5 text-xs text-neutral-500">
        {a.ref ? `#${a.ref} · ` : ''}{a.amount_kobo != null ? `${formatNaira(Number(a.amount_kobo))} · ` : ''}{when(a.created_at)}
      </p>
    </li>
  );
}
