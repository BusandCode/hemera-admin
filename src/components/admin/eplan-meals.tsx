'use client';

// E-Plan meals for one plan. Admin orders the food from the restaurant outside Hemera, then records
// it here and moves it along: Surprise Meal → On the Way (rider dispatched, customer gets a push) →
// Delivered or Delivery Missed. The procurement cost comes off the plan only at that last step.
// The cost is internal: the customer never sees it.
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bike, CheckCircle2, Gift, Pencil, PlusCircle, XCircle, AlertTriangle } from 'lucide-react';
import { confirmDialog } from '@/lib/confirm';

type Meal = {
  id: string;
  meal_name: string | null;
  restaurant_name: string | null;
  amount_kobo: number;
  status: 'surprise_pending' | 'in_transit' | 'delivered' | 'delivery_failed' | 'cancelled';
  dispatched_at: string | null;
  delivered_at: string | null;
  resolved_at: string | null;
  charged: boolean;
  charged_kobo: number;
  created_at: string;
};
type Data = {
  meals: Meal[];
  summary: { balance_kobo: number; held_kobo: number; free_kobo: number; charged_kobo: number; delivered: number; missed: number };
  plan_status: string | null;
};

const naira = (k: number) => `₦${(Number(k ?? 0) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

const STATUS: Record<Meal['status'], { label: string; cls: string }> = {
  surprise_pending: { label: 'Surprise Meal', cls: 'bg-purple-50 text-purple-700 ring-purple-200' },
  in_transit: { label: 'On the Way', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  delivered: { label: 'Delivered', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  delivery_failed: { label: 'Delivery Missed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  cancelled: { label: 'Cancelled', cls: 'bg-neutral-100 text-neutral-500 ring-neutral-200' },
};

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as any)?.error ?? `Request failed (${res.status})`);
  return json;
}

export function EPlanMeals({ planId }: { planId: string }) {
  const qc = useQueryClient();
  const key = ['eplan-meals', planId];
  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: () => call(`/api/admin/eplan/${planId}/meals`, 'GET') as Promise<Data>,
    refetchInterval: 20000,
  });
  const { data: restaurants } = useQuery({
    queryKey: ['eplan-restaurants'],
    queryFn: async () => {
      const res = await call('/api/admin/partners?type=echop&status=active', 'GET').catch(() => ({ rows: [] }));
      return ((res as any).rows ?? []).map((r: any) => String(r.name)).filter(Boolean) as string[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const [form, setForm] = useState({ meal_name: '', restaurant_name: '', cost: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState({ meal_name: '', restaurant_name: '', cost: '' });
  const [missing, setMissing] = useState<string | null>(null);   // meal id being marked "missed"
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => { if (!missing) setConfirmed(false); }, [missing]);

  const refresh = () => qc.invalidateQueries();
  const active = data?.plan_status === 'active';
  const s = data?.summary;

  async function run(id: string, fn: () => Promise<unknown>, done: string) {
    setBusy(id);
    try {
      await fn();
      toast.success(done);
      await refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Something went wrong.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function add(dispatch: boolean) {
    if (dispatch) {
      const ok = await confirmDialog({
        title: 'Dispatch the rider now?',
        description: `The customer gets a “Something is coming…” notification. ${form.cost ? `${naira(Number(form.cost) * 100)} is held from the plan until the meal is delivered or missed.` : ''}`,
        confirmLabel: 'Dispatch',
      });
      if (!ok) return;
    }
    const ok = await run('new', () => call(`/api/admin/eplan/${planId}/meals`, 'POST', {
      meal_name: form.meal_name, restaurant_name: form.restaurant_name, cost_naira: form.cost,
      status: dispatch ? 'in_transit' : 'surprise_pending',
    }), dispatch ? 'Meal on the way' : 'Surprise Meal added');
    if (ok) setForm({ meal_name: '', restaurant_name: '', cost: '' });
  }

  async function move(m: Meal, status: Meal['status'], extra: Record<string, unknown> = {}) {
    const cost = naira(m.amount_kobo);
    const copy: Partial<Record<Meal['status'], { title: string; description: string; label: string; done: string; destructive?: boolean }>> = {
      in_transit: { title: 'Dispatch the rider?', description: `The customer gets a “Something is coming…” notification. ${cost} is held from the plan. Nothing is charged yet.`, label: 'Dispatch', done: 'Meal on the way' },
      delivered: { title: 'Mark as delivered?', description: `${cost} comes off the customer’s E-Plan balance now. This can’t be undone.`, label: 'Mark delivered', done: 'Delivered — charged ' + cost },
      cancelled: { title: 'Cancel this meal?', description: 'Nothing is charged and the customer doesn’t see it any more.', label: 'Cancel meal', done: 'Meal cancelled', destructive: true },
    };
    const c = copy[status];
    if (c) {
      const ok = await confirmDialog({ title: c.title, description: c.description, confirmLabel: c.label, destructive: c.destructive });
      if (!ok) return;
    }
    await run(m.id, () => call(`/api/admin/eplan/meals/${m.id}`, 'PATCH', { status, ...extra }),
      c?.done ?? (status === 'delivery_failed' ? 'Marked as missed — charged ' + cost : 'Updated'));
  }

  async function saveEdit(m: Meal) {
    const body: Record<string, unknown> = { meal_name: edit.meal_name, restaurant_name: edit.restaurant_name };
    if (!m.charged) body.cost_naira = edit.cost;
    const ok = await run(m.id, () => call(`/api/admin/eplan/meals/${m.id}`, 'PATCH', body), 'Meal saved');
    if (ok) setEditing(null);
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">Meals</h2>
          <p className="mt-1 text-xs text-neutral-500">
            Order the meal from the restaurant yourself, record it here, then update it as it moves. The cost is
            charged only when you mark it Delivered or Delivery Missed. Customers never see the cost.
          </p>
        </div>
      </div>

      {s && (
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <Tile label="Plan balance" value={naira(s.balance_kobo)} />
          <Tile label="Held for meals on the way" value={naira(s.held_kobo)} />
          <Tile label="Available for new meals" value={naira(s.free_kobo)} strong />
          <Tile label="Charged so far" value={naira(s.charged_kobo)} sub={`${s.delivered} delivered · ${s.missed} missed`} />
        </div>
      )}

      {active ? (
        <div className="mt-5 rounded-xl bg-neutral-50 p-4">
          <p className="text-sm font-semibold text-neutral-900">Add a meal</p>
          <div className="mt-3 grid gap-3 md:grid-cols-[1.4fr_1.2fr_0.8fr]">
            <input value={form.meal_name} onChange={(e) => setForm({ ...form, meal_name: e.target.value })}
              placeholder="Meal, e.g. Jollof rice & chicken" className={inputCls} />
            <input value={form.restaurant_name} onChange={(e) => setForm({ ...form, restaurant_name: e.target.value })}
              placeholder="Restaurant" list="eplan-restaurants" className={inputCls} />
            <input value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value.replace(/[^\d.]/g, '') })}
              placeholder="Cost paid (₦)" inputMode="decimal" className={inputCls} />
          </div>
          <datalist id="eplan-restaurants">
            {(restaurants ?? []).map((r) => <option key={r} value={r} />)}
          </datalist>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy === 'new'} onClick={() => add(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-white px-3 py-2 text-xs font-medium text-purple-700 hover:bg-purple-50 disabled:opacity-50">
              <Gift className="h-3.5 w-3.5" /> Save as Surprise Meal
            </button>
            <button type="button" disabled={busy === 'new'} onClick={() => add(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1020] px-3 py-2 text-xs font-medium text-white hover:bg-[#1C2440] disabled:opacity-50">
              <Bike className="h-3.5 w-3.5" /> Save & dispatch rider
            </button>
          </div>
          <p className="mt-2 text-[11px] text-neutral-500">
            A Surprise Meal can be saved without details. To dispatch, enter the meal, restaurant and cost.
          </p>
        </div>
      ) : data ? (
        <p className="mt-4 text-xs text-neutral-500">
          This plan is <strong>{data.plan_status}</strong>, so no new meals can be added. Meals already on the way can still be completed.
        </p>
      ) : null}

      {error && <p className="mt-4 text-sm text-red-600">{(error as Error).message}</p>}
      {isLoading && <p className="mt-4 text-sm text-neutral-500">Loading…</p>}
      {data && data.meals.length === 0 && <p className="mt-4 text-sm text-neutral-500">No meals yet.</p>}

      <ul className="mt-4 divide-y divide-neutral-100">
        {(data?.meals ?? []).map((m) => {
          const st = STATUS[m.status];
          const open = m.status === 'surprise_pending' || m.status === 'in_transit';
          return (
            <li key={m.id} className="py-3">
              {editing === m.id ? (
                <div className="grid gap-2 md:grid-cols-[1.4fr_1.2fr_0.8fr_auto]">
                  <input value={edit.meal_name} onChange={(e) => setEdit({ ...edit, meal_name: e.target.value })} placeholder="Meal" className={inputCls} />
                  <input value={edit.restaurant_name} onChange={(e) => setEdit({ ...edit, restaurant_name: e.target.value })} placeholder="Restaurant" list="eplan-restaurants" className={inputCls} />
                  <input value={edit.cost} disabled={m.charged} onChange={(e) => setEdit({ ...edit, cost: e.target.value.replace(/[^\d.]/g, '') })} placeholder="Cost (₦)" className={inputCls} />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => saveEdit(m)} disabled={busy === m.id} className="rounded-lg bg-[#0B1020] px-3 py-2 text-xs font-medium text-white disabled:opacity-50">Save</button>
                    <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-600">Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-neutral-900">{m.meal_name ?? <span className="italic text-neutral-400">Meal not chosen yet</span>}</p>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${st.cls}`}>{st.label}</span>
                    </div>
                    <p className="text-xs text-neutral-500">
                      {m.restaurant_name ?? 'Restaurant not set'} · cost {m.amount_kobo ? naira(m.amount_kobo) : '—'}
                      {m.charged ? ` · charged ${naira(m.charged_kobo)}` : m.status === 'in_transit' ? ' · held, not charged yet' : ''}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Added {when(m.created_at)}
                      {m.dispatched_at ? ` · dispatched ${when(m.dispatched_at)}` : ''}
                      {m.resolved_at ? ` · ${m.status === 'delivered' ? 'delivered' : 'missed'} ${when(m.resolved_at)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    {m.status !== 'cancelled' && (
                      <button type="button" onClick={() => { setEditing(m.id); setEdit({ meal_name: m.meal_name ?? '', restaurant_name: m.restaurant_name ?? '', cost: m.amount_kobo ? String(m.amount_kobo / 100) : '' }); }}
                        className={ghostBtn}><Pencil className="h-3.5 w-3.5" /> Edit</button>
                    )}
                    {m.status === 'surprise_pending' && (
                      <button type="button" disabled={busy === m.id} onClick={() => move(m, 'in_transit')} className={darkBtn}>
                        <Bike className="h-3.5 w-3.5" /> Dispatch rider</button>
                    )}
                    {m.status === 'in_transit' && (
                      <>
                        <button type="button" disabled={busy === m.id} onClick={() => move(m, 'delivered')} className={greenBtn}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Delivered</button>
                        <button type="button" disabled={busy === m.id} onClick={() => setMissing(m.id)} className={redOutline}>
                          <AlertTriangle className="h-3.5 w-3.5" /> Delivery missed</button>
                      </>
                    )}
                    {open && (
                      <button type="button" disabled={busy === m.id} onClick={() => move(m, 'cancelled')} className={ghostBtn}>
                        <XCircle className="h-3.5 w-3.5" /> Cancel meal</button>
                    )}
                  </div>
                </div>
              )}

              {missing === m.id && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
                  <p className="text-sm font-medium text-red-900">Mark as Delivery Missed?</p>
                  <p className="mt-1 text-xs text-red-800">
                    {naira(m.amount_kobo)} comes off the customer’s E-Plan balance. Only do this if the meal was prepared
                    and the rider really tried to deliver it.
                  </p>
                  <label className="mt-2 flex items-center gap-2 text-xs text-red-900">
                    <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                    I confirm the meal was prepared and the rider attempted delivery.
                  </label>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={!confirmed || busy === m.id}
                      onClick={async () => { await move(m, 'delivery_failed', { confirm_failed: true }); setMissing(null); }}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50">
                      Mark as missed
                    </button>
                    <button type="button" onClick={() => setMissing(null)} className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs text-red-700">Back</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {active && (
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-neutral-400">
          <PlusCircle className="h-3 w-3" /> Customers see: Surprise Meal → On the Way → the meal and restaurant once delivered, or Delivery Missed.
        </p>
      )}
    </div>
  );
}

const inputCls = 'h-9 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100';
const ghostBtn = 'inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50';
const darkBtn = 'inline-flex items-center gap-1.5 rounded-lg bg-[#0B1020] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1C2440] disabled:opacity-50';
const greenBtn = 'inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50';
const redOutline = 'inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50';

function Tile({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl px-4 py-3 ${strong ? 'bg-[#0B1020] text-white' : 'border border-neutral-200 bg-white'}`}>
      <p className={`text-[11px] uppercase tracking-wider ${strong ? 'text-white/60' : 'text-neutral-500'}`}>{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
      {sub ? <p className={`text-[11px] ${strong ? 'text-white/60' : 'text-neutral-500'}`}>{sub}</p> : null}
    </div>
  );
}
