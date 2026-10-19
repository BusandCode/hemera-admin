'use client';

// Dispatch: what needs a rider now. E-Chop checkouts with each restaurant's progress,
// E-Wash pickups and deliveries, and alerts (timeouts, late kitchens, ready for dispatch).
// Refreshes every 15 seconds.
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, Bell, CheckCircle2, Clock, RefreshCw, Store, Truck } from 'lucide-react';
import type { DispatchBoard, DispatchCheckout, DispatchRestaurant, DispatchWash } from '@/lib/admin/dispatch';
import { confirmDialog } from '@/lib/confirm';

const QUESTIONS: Record<string, string> = {
  picked_up: 'Mark as collected by the rider?',
  at_laundry: 'Mark as delivered to the laundry?',
  out_for_delivery: 'Mark as out for delivery?',
  delivered: 'Mark as delivered?',
};

async function setStatus(orderId: string, status: string) {
  const res = await fetch(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
}

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const minsSince = (iso: string | null, now: number) =>
  iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000)) : null;

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export default function DispatchPage() {
  const queryClient = useQueryClient();
  const now = useNow();
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['dispatch-board'],
    queryFn: async () => {
      const res = await fetch('/api/admin/dispatch', { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as DispatchBoard;
    },
    refetchInterval: 15000,
  });

  async function run(key: string, ids: string[], status: string, label: string) {
    const ok = await confirmDialog({
      title: QUESTIONS[status] ?? 'Update this order?',
      description:
        ids.length > 1
          ? `${ids.length} orders will be updated. This changes what the customer and partner see.`
          : 'This changes what the customer and partner see.',
      confirmLabel: 'Yes, update',
      tone: status === 'delivered' ? 'success' : 'info',
    });
    if (!ok) return;
    setBusy(key);
    let failed = 0;
    let lastError = '';
    for (const id of ids) {
      try {
        await setStatus(id, status);
      } catch (e) {
        failed++;
        lastError = e instanceof Error ? e.message : String(e);
      }
    }
    setBusy(null);
    await queryClient.invalidateQueries({ queryKey: ['dispatch-board'] });
    if (failed) toast.error(`${failed} not updated: ${lastError}`);
    else toast.success(label);
  }

  async function markSeen(ids?: string[]) {
    await fetch('/api/admin/dispatch', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seen: ids ?? 'all' }),
    });
    await queryClient.invalidateQueries({ queryKey: ['dispatch-board'] });
  }

  if (isLoading) return <div className="text-sm text-neutral-500">Loading dispatch…</div>;
  if (error || !data) return <div className="text-sm text-red-600">{(error as Error)?.message ?? 'Could not load.'}</div>;

  const unseen = data.alerts.filter((a) => !a.seen_at);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Dispatch</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Restaurants accept within {data.settings.accept_minutes} min and prepare within {data.settings.prep_minutes} min.
            Plan pickups as restaurants become ready.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 hover:border-neutral-300"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Alerts */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-neutral-500">
            <Bell className="h-4 w-4" /> Alerts {unseen.length > 0 && <span className="rounded-full bg-[#E23A2E] px-2 py-0.5 text-[11px] text-white">{unseen.length}</span>}
          </h2>
          {unseen.length > 0 && (
            <button type="button" onClick={() => markSeen()} className="text-xs font-medium text-neutral-600 hover:text-neutral-900">
              Mark all seen
            </button>
          )}
        </div>
        {data.alerts.length === 0 ? (
          <p className="text-sm text-neutral-500">No alerts in the last 2 days.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {data.alerts.slice(0, 25).map((a) => (
              <li key={a.id} className={`flex items-start gap-3 py-2.5 ${a.seen_at ? 'opacity-60' : ''}`}>
                {a.priority === 'high' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E23A2E]" />
                ) : (
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-neutral-900">{a.title}</p>
                  <p className="text-xs text-neutral-600">{a.body}</p>
                </div>
                <span className="shrink-0 text-xs text-neutral-400">{time(a.created_at)}</span>
                {a.order_id && (
                  <Link href={`/admin/orders/${a.order_id}`} className="shrink-0 text-xs font-medium text-neutral-700 hover:underline">
                    Open
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* E-Chop */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          <Store className="h-4 w-4" /> E-Chop · {data.checkouts.length} active
        </h2>
        {data.checkouts.length === 0 && <p className="text-sm text-neutral-500">No active food orders.</p>}
        {data.checkouts.map((c) => (
          <CheckoutCard key={c.key} c={c} now={now} busy={busy} run={run} prepMinutes={data.settings.prep_minutes} />
        ))}
      </section>

      {/* E-Wash */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          <Truck className="h-4 w-4" /> E-Wash · {data.wash.length} active
        </h2>
        {data.wash.length === 0 ? (
          <p className="text-sm text-neutral-500">No active laundry orders.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="bg-neutral-50 text-left text-xs uppercase tracking-wider text-neutral-500">
                  <th className="px-3 py-2 font-medium">Order</th>
                  <th className="px-3 py-2 font-medium">Customer / pickup</th>
                  <th className="px-3 py-2 font-medium">Laundry</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Next step</th>
                </tr>
              </thead>
              <tbody>
                {data.wash.map((w) => (
                  <WashRow key={w.id} w={w} busy={busy} run={run} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function CheckoutCard({
  c,
  now,
  busy,
  run,
  prepMinutes,
}: {
  c: DispatchCheckout;
  now: number;
  busy: string | null;
  run: (key: string, ids: string[], status: string, label: string) => Promise<void>;
  prepMinutes: number;
}) {
  const allReady = c.ready === c.active;
  const allHanded = c.handed === c.active;
  const live = c.restaurants.filter((r) => r.rank >= 0);
  const handedIds = live.filter((r) => r.rank === 4).map((r) => r.id);
  const outIds = live.filter((r) => r.rank === 5).map((r) => r.id);

  return (
    <div className={`rounded-xl border bg-white p-5 ${allReady && !allHanded ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-neutral-200'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-neutral-900">#{c.ref}</span>
            {allReady && !allHanded && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">READY FOR DISPATCH</span>
            )}
            <span className="text-xs text-neutral-500">
              {c.ready}/{c.active} ready · {c.handed}/{c.active} with rider · placed {time(c.created_at)}
            </span>
          </div>
          <p className="mt-1 truncate text-sm text-neutral-700">
            {c.customer ?? 'Customer'} · {c.address ?? 'No address'} {c.slot ? `· ${c.slot}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {handedIds.length > 0 && (
            <ActionButton
              disabled={busy === c.key + ':out'}
              onClick={() => run(c.key + ':out', handedIds, 'out_for_delivery', 'Marked out for delivery')}
            >
              Out for delivery ({handedIds.length})
            </ActionButton>
          )}
          {outIds.length > 0 && (
            <ActionButton
              disabled={busy === c.key + ':done'}
              onClick={() => run(c.key + ':done', outIds, 'delivered', 'Marked delivered')}
            >
              Delivered ({outIds.length})
            </ActionButton>
          )}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <tbody>
            {c.restaurants.map((r) => (
              <RestaurantRow key={r.id} r={r} now={now} busy={busy} run={run} prepMinutes={prepMinutes} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RestaurantRow({
  r,
  now,
  busy,
  run,
  prepMinutes,
}: {
  r: DispatchRestaurant;
  now: number;
  busy: string | null;
  run: (key: string, ids: string[], status: string, label: string) => Promise<void>;
  prepMinutes: number;
}) {
  let timer = '';
  if (r.rank === 0) {
    const left = Math.ceil((new Date(r.accept_deadline).getTime() - now) / 60000);
    timer = left > 0 ? `${left} min left to accept` : 'Accept time is up';
  } else if (r.rank === 1 || r.rank === 2) {
    const m = minsSince(r.preparing_at ?? r.accepted_at, now) ?? 0;
    timer = `${m} / ${prepMinutes} min`;
  } else if (r.rank === 3) {
    timer = `Ready ${minsSince(r.ready_at, now) ?? 0} min ago`;
  } else if (r.rank === 4) {
    timer = `With rider since ${r.handed_over_at ? time(r.handed_over_at) : '—'}`;
  }

  const tone =
    r.rank < 0 ? 'text-neutral-400 line-through'
      : r.rank === 3 ? 'text-emerald-700'
        : r.late ? 'text-[#E23A2E]' : 'text-neutral-800';

  return (
    <tr className="border-t border-neutral-100 align-top">
      <td className="py-2 pr-3">
        <Link href={`/admin/orders/${r.id}`} className="font-medium text-neutral-900 hover:underline">{r.store}</Link>
        <span className="block font-mono text-xs text-neutral-500">{r.ref}</span>
        {r.store_address && <span className="block text-xs text-neutral-500">{r.store_address}</span>}
      </td>
      <td className="py-2 pr-3 text-xs text-neutral-600">{r.items}</td>
      <td className={`whitespace-nowrap py-2 pr-3 ${tone}`}>
        {r.rank === 3 ? <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" /> : r.late ? <Clock className="mr-1 inline h-3.5 w-3.5" /> : null}
        {r.status_text}
        {r.refund_status === 'failed' && <span className="block text-xs text-[#E23A2E]">Refund failed — refund manually</span>}
      </td>
      <td className="whitespace-nowrap py-2 pr-3 text-xs text-neutral-500">{timer}</td>
      <td className="whitespace-nowrap py-2 text-right">
        {r.rank === 3 && (
          <ActionButton
            disabled={busy === r.id}
            onClick={() => run(r.id, [r.id], 'picked_up', `${r.store}: handed to rider`)}
          >
            Collected by rider
          </ActionButton>
        )}
      </td>
    </tr>
  );
}

function WashRow({
  w,
  busy,
  run,
}: {
  w: DispatchWash;
  busy: string | null;
  run: (key: string, ids: string[], status: string, label: string) => Promise<void>;
}) {
  // Hemera's steps for laundry: collect from customer → bring to laundry → (laundry washes) → deliver back.
  const next =
    w.rank === 1 ? { status: 'picked_up', label: 'Picked up from customer' }
      : w.rank === 2 ? { status: 'at_laundry', label: 'Delivered to laundry' }
        : w.rank === 5 ? { status: 'out_for_delivery', label: 'Out for delivery' }
          : w.rank === 6 ? { status: 'delivered', label: 'Delivered' }
            : null;
  return (
    <tr className="border-t border-neutral-100 align-top">
      <td className="px-3 py-2">
        <Link href={`/admin/orders/${w.id}`} className="font-mono text-xs font-semibold text-neutral-900 hover:underline">
          {w.ref ?? w.id.slice(0, 8)}
        </Link>
        <span className="block text-xs text-neutral-500">{time(w.created_at)}</span>
      </td>
      <td className="px-3 py-2">
        <span className="text-neutral-900">{w.customer ?? 'Customer'}</span>
        <span className="block text-xs text-neutral-500">{w.address ?? '—'}</span>
        {(w.area || w.slot) && <span className="block text-xs text-neutral-500">{[w.area, w.slot].filter(Boolean).join(' · ')}</span>}
      </td>
      <td className="px-3 py-2 text-neutral-700">{w.laundry ?? <span className="text-neutral-400">Not taken yet</span>}</td>
      <td className="px-3 py-2 text-neutral-800">{w.status_text}</td>
      <td className="px-3 py-2">
        {next ? (
          <ActionButton disabled={busy === w.id} onClick={() => run(w.id, [w.id], next.status, next.label)}>
            {next.label}
          </ActionButton>
        ) : (
          <span className="text-xs text-neutral-400">{w.rank === 0 ? 'Waiting for a laundry' : 'Laundry is working on it'}</span>
        )}
      </td>
    </tr>
  );
}

function ActionButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1c2440] disabled:opacity-50"
    >
      {children}
    </button>
  );
}
