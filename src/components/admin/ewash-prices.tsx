'use client';

// E-Wash pay-per-order prices: for each laundry item admin sets what the customer pays and
// Hemera's commission. The laundry partner's share (price − commission) is worked out here
// and by the database when an order is placed. Saved in pricing_settings:
//   wash_<item>             customer price (₦ per piece)
//   wash_<item>_commission  Hemera's commission (₦ per piece)
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { confirmDialog } from '@/lib/confirm';

const ITEMS: { key: string; label: string; group: string }[] = [
  { key: 'wash_men_shirt', label: "Men's Shirt", group: 'Men' },
  { key: 'wash_men_trousers', label: "Men's Trousers", group: 'Men' },
  { key: 'wash_men_native', label: "Men's Native", group: 'Men' },
  { key: 'wash_men_tshirt', label: "Men's T-shirt", group: 'Men' },
  { key: 'wash_suit', label: "Men's Suit (per piece)", group: 'Men' },
  { key: 'wash_women_dress', label: "Women's Dress", group: 'Women' },
  { key: 'wash_women_blouse', label: "Women's Blouse", group: 'Women' },
  { key: 'wash_women_trousers', label: "Women's Trousers", group: 'Women' },
  { key: 'wash_women_gown', label: "Women's Gown", group: 'Women' },
  { key: 'wash_underwear', label: 'Underwear', group: 'Others' },
  { key: 'wash_blanket', label: 'Blanket', group: 'Others' },
  { key: 'wash_duvet', label: 'Duvet', group: 'Others' },
  { key: 'wash_curtains', label: 'Curtains', group: 'Others' },
];

const ngn = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;

export function EWashPricesPanel() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['pricing-ewash-items'],
    queryFn: async () => {
      const res = await fetch('/api/admin/pricing', { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      const m = new Map<string, number>();
      for (const r of ((body as any).current ?? []) as { key: string; value: number }[]) m.set(r.key, Number(r.value));
      return m;
    },
  });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => setEdits({}), [data]);

  const current = (key: string) => data?.get(key) ?? 0;
  const value = (key: string) => (key in edits ? edits[key] : String(current(key)));
  const num = (key: string) => {
    const n = Number(value(key));
    return Number.isFinite(n) ? n : NaN;
  };

  const problems = useMemo(() => {
    const out: Record<string, string> = {};
    for (const it of ITEMS) {
      const price = num(it.key);
      const comm = num(`${it.key}_commission`);
      if (!Number.isFinite(price) || price < 0) out[it.key] = 'Enter a price of ₦0 or more.';
      else if (!Number.isFinite(comm) || comm < 0) out[it.key] = 'Enter a commission of ₦0 or more.';
      else if (comm > price) out[it.key] = 'Commission can’t be more than the price.';
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits, data]);

  const dirty = Object.keys(edits).filter((k) => edits[k] !== '' && Number(edits[k]) !== current(k));

  async function save() {
    if (dirty.length === 0) {
      toast.info('Nothing to save');
      return;
    }
    if (Object.keys(problems).length) {
      toast.error('Fix the highlighted rows first.');
      return;
    }
    const ok = await confirmDialog({
      title: 'Save E-Wash prices?',
      description: `${dirty.length} value${dirty.length === 1 ? '' : 's'} will change. New orders use the new prices; orders already placed keep theirs.`,
      confirmLabel: 'Save prices',
    });
    if (!ok) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/pricing', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates: dirty.map((k) => ({ key: k, value: Number(edits[k]), note: 'E-Wash prices' })) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      toast.success('E-Wash prices saved');
      await qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">E-Wash prices & commission (per piece)</h2>
          <p className="mt-1 max-w-2xl text-xs text-neutral-500">
            Customers pay the price. Hemera keeps the commission. The laundry partner gets the rest,
            added to their wallet when the order is delivered.
          </p>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving || dirty.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B1020] px-4 py-2 text-sm font-medium text-white hover:bg-[#1C2440] disabled:opacity-40"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : dirty.length ? `Save ${dirty.length} change${dirty.length === 1 ? '' : 's'}` : 'Saved'}
        </button>
      </div>

      {isLoading ? (
        <p className="mt-4 text-sm text-neutral-500">Loading…</p>
      ) : error ? (
        <p className="mt-4 text-sm text-red-600">{(error as Error).message}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-neutral-500">
                <th className="py-2 pr-4 font-medium">Item</th>
                <th className="py-2 pr-4 font-medium">Customer pays (₦)</th>
                <th className="py-2 pr-4 font-medium">Hemera commission (₦)</th>
                <th className="py-2 font-medium">Laundry gets</th>
              </tr>
            </thead>
            <tbody>
              {ITEMS.map((it, i) => {
                const price = num(it.key);
                const comm = num(`${it.key}_commission`);
                const gets = Number.isFinite(price) && Number.isFinite(comm) ? price - comm : NaN;
                const bad = problems[it.key];
                const newGroup = i === 0 || ITEMS[i - 1].group !== it.group;
                return [
                  newGroup ? (
                    <tr key={`${it.group}-h`}>
                      <td colSpan={4} className="pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                        {it.group}
                      </td>
                    </tr>
                  ) : null,
                  <tr key={it.key} className="border-t border-neutral-100 align-top">
                    <td className="py-2.5 pr-4 font-medium text-neutral-900">{it.label}</td>
                    <td className="py-2 pr-4">
                      <input
                        inputMode="numeric"
                        value={value(it.key)}
                        onChange={(e) => setEdits((p) => ({ ...p, [it.key]: e.target.value.replace(/[^\d.]/g, '') }))}
                        className="h-9 w-28 rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-neutral-400"
                      />
                    </td>
                    <td className="py-2 pr-4">
                      <input
                        inputMode="numeric"
                        value={value(`${it.key}_commission`)}
                        onChange={(e) =>
                          setEdits((p) => ({ ...p, [`${it.key}_commission`]: e.target.value.replace(/[^\d.]/g, '') }))
                        }
                        className="h-9 w-28 rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-neutral-400"
                      />
                    </td>
                    <td className="py-2.5">
                      {bad ? (
                        <span className="text-xs text-red-600">{bad}</span>
                      ) : (
                        <span className="font-semibold text-emerald-700">{ngn(gets)}</span>
                      )}
                    </td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
