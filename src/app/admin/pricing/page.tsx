'use client';

import { useEffect, useMemo, useState } from 'react';
import { Save, History, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { usePricing, useSavePricing, PRICING_GROUPS } from '@/lib/queries/pricing';
import { useWashPlans, useSaveWashPlans, type WashPlanRow } from '@/lib/queries/washPlans';
import { confirmDialog } from '@/lib/confirm';
import { formatDateTime, formatNaira } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ImageUploader } from '@/components/admin/image-uploader';
import { EWashPricesPanel } from '@/components/admin/ewash-prices';

type Tab = 'current' | 'plans' | 'history';

export default function PricingPage() {
  const [tab, setTab] = useState<Tab>('current');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Pricing & Fees</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Only superadmins can change these. New orders use the new values; existing
          orders keep the amounts they were charged.
        </p>
      </div>

      <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
        {(['current', 'plans', 'history'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={
              tab === t
                ? 'rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white'
                : 'rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
            }
          >
            {t === 'current' ? 'Global fees' : t === 'plans' ? 'E-Wash Plans' : 'Change history'}
          </button>
        ))}
      </div>

      {tab === 'current' && (
        <>
          <FeesPanel />
          <EWashPricesPanel />
        </>
      )}
      {tab === 'plans' && <PlansPanel />}
      {tab === 'history' && <HistoryPanel />}
    </div>
  );
}

// Extra settings for E-Chop: commission and order timing. Added here in case the shared
// pricing list doesn't have them yet (anything it already has isn't shown twice).
const EXTRA_PRICING_GROUPS = [
  {
    title: 'E-Wash pay-per-order prices (₦ per piece) — what customers are charged',
    keys: [
      { key: 'wash_men_shirt', label: "Men's Shirt", unit: 'naira' },
      { key: 'wash_men_trousers', label: "Men's Trousers", unit: 'naira' },
      { key: 'wash_men_native', label: "Men's Native", unit: 'naira' },
      { key: 'wash_men_tshirt', label: "Men's T-shirt", unit: 'naira' },
      { key: 'wash_women_dress', label: "Women's Dress", unit: 'naira' },
      { key: 'wash_women_blouse', label: "Women's Blouse", unit: 'naira' },
      { key: 'wash_women_trousers', label: "Women's Trousers", unit: 'naira' },
      { key: 'wash_women_gown', label: "Women's Gown", unit: 'naira' },
      { key: 'wash_suit', label: "Men's Suit (per piece)", unit: 'naira' },
      { key: 'wash_underwear', label: 'Underwear', unit: 'naira' },
      { key: 'wash_blanket', label: 'Blanket', unit: 'naira' },
      { key: 'wash_duvet', label: 'Duvet', unit: 'naira' },
      { key: 'wash_curtains', label: 'Curtains', unit: 'naira' },
    ],
  },
  {
    title: 'E-Wash fees (₦ per order)',
    keys: [
      { key: 'laundry_dispatch_fee', label: 'Pickup & delivery fee', unit: 'naira' },
      { key: 'laundry_service_charge', label: 'Service charge', unit: 'naira' },
      { key: 'laundry_express_fee', label: 'Express fee', unit: 'naira' },
    ],
  },
  {
    title: 'E-Chop commission (per restaurant in each order)',
    keys: [
      { key: 'echop_commission_threshold', label: 'Food total threshold (₦)', unit: 'naira' },
      { key: 'echop_commission_below', label: 'Hemera commission when food is below the threshold (₦)', unit: 'naira' },
      { key: 'echop_commission_above', label: 'Hemera commission when food is the threshold or more (₦)', unit: 'naira' },
    ],
  },
  {
    title: 'E-Wash fees (₦ per order)',
    keys: [
      { key: 'laundry_dispatch_fee', label: 'Pickup & delivery fee', unit: 'naira' },
      { key: 'laundry_service_charge', label: 'Service charge', unit: 'naira' },
      { key: 'laundry_express_fee', label: 'Express fee', unit: 'naira' },
    ],
  },
  {
    title: 'E-Chop order timing (minutes / %)',
    keys: [
      { key: 'echop_accept_minutes', label: 'Restaurant must accept within (minutes)', unit: '' },
      { key: 'echop_accept_reminder_minutes', label: 'Remind the restaurant after (minutes)', unit: '' },
      { key: 'echop_prep_minutes', label: 'Alert admin if preparing longer than (minutes)', unit: '' },
      { key: 'echop_ready_milestone_percent', label: 'First "ready" update when this % of restaurants are ready', unit: 'percent' },
    ],
  },
  {
    title: 'Our Products (₦ per order)',
    keys: [
      { key: 'shop_delivery_fee', label: 'Delivery fee', unit: 'naira' },
    ],
  },
  {
    title: 'E-Chop "Popular" tag',
    keys: [
      { key: 'echop_popular_min_sold', label: 'A meal shows "Popular" after this many sold in the last 30 days', unit: '' },
    ],
  },
];
const KNOWN_PRICING_KEYS = new Set(
  PRICING_GROUPS.flatMap((g) => g.keys.map((k) => (k as { key: string }).key)),
);
// Laundry item prices and commissions have their own table below (EWashPricesPanel), and the
// old % commissions are no longer used. Each setting is shown once.
const RETIRED = (key: string) =>
  key.startsWith('wash_') || key === 'echop_commission_percent' || key === 'ewash_commission_percent';
const SHOWN = new Set<string>();
const ALL_PRICING_GROUPS = [
  ...PRICING_GROUPS,
  ...EXTRA_PRICING_GROUPS
    .map((g) => ({ ...g, keys: g.keys.filter((k) => !KNOWN_PRICING_KEYS.has(k.key)) }))
    .filter((g) => g.keys.length > 0),
]
  .map((g: any) => ({
    ...g,
    keys: g.keys.filter((k: any) => {
      const key = String(k.key);
      if (RETIRED(key) || SHOWN.has(key)) return false;
      SHOWN.add(key);
      return true;
    }),
  }))
  .filter((g: any) => g.keys.length > 0) as unknown as typeof PRICING_GROUPS;

function FeesPanel() {
  const { data, isLoading, error } = usePricing();
  const save = useSavePricing();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const currentMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const row of data?.current ?? []) m.set(row.key, row.value);
    return m;
  }, [data]);

  useEffect(() => {
    setEdits({});
    setErrors({});
  }, [currentMap]);

  const dirtyKeys = Object.keys(edits).filter((key) => {
    const v = edits[key];
    if (v === '') return false;
    return Number(v) !== currentMap.get(key);
  });

  function setEdit(key: string, value: string) {
    setEdits((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function valueFor(key: string): string {
    if (key in edits) return edits[key];
    const v = currentMap.get(key);
    return v == null ? '' : String(v);
  }

  async function handleSave() {
    if (dirtyKeys.length === 0) {
      toast.info('Nothing to save');
      return;
    }
    const newErrors: Record<string, string> = {};
    for (const key of dirtyKeys) {
      const n = Number(edits[key]);
      if (!Number.isFinite(n) || n < 0) newErrors[key] = 'Enter a number >= 0';
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Fix the highlighted fields');
      return;
    }
    const ok = await confirmDialog({
      title: 'Save fee changes?',
      description: `${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'} will apply to new orders.`,
      confirmLabel: 'Save',
    });
    if (!ok) return;
    try {
      await save.mutateAsync(dirtyKeys.map((key) => ({ key, value: Number(edits[key]) })));
      toast.success(`Saved ${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'}`);
      setEdits({});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  if (isLoading) return <div className="text-sm text-neutral-500">Loading...</div>;
  if (error || !data)
    return <div className="text-sm text-red-600">{(error as Error)?.message}</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <Button
          onClick={handleSave}
          disabled={save.isPending || dirtyKeys.length === 0}
          className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          <Save className="mr-2 h-4 w-4" />
          {save.isPending ? 'Saving...' : dirtyKeys.length > 0 ? `Save ${dirtyKeys.length}` : 'Save changes'}
        </Button>
      </div>

      {ALL_PRICING_GROUPS.map((group) => (
        <div key={group.title} className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
            {group.title}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.keys.map((item) => {
              const value = valueFor(item.key);
              const dirty = item.key in edits && Number(edits[item.key]) !== currentMap.get(item.key);
              return (
                <div key={item.key} className="space-y-1.5">
                  <label className="block text-xs font-medium text-neutral-700">
                    {item.label}
                    {dirty && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        UNSAVED
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">
                      {item.unit === 'naira' ? 'N' : item.unit === 'percent' ? '%' : ''}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step="1"
                      value={value}
                      onChange={(e) => setEdit(item.key, e.target.value)}
                      className={item.unit ? 'pl-7' : ''}
                    />
                  </div>
                  {errors[item.key] && <p className="text-xs text-red-600">{errors[item.key]}</p>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PlansPanel() {
  const { data, isLoading, error } = useWashPlans();
  const save = useSaveWashPlans();

  const [plans, setPlans] = useState<WashPlanRow[]>([]);
  const [durations, setDurations] = useState<Array<{ months: number; save_pct: number }>>([]);

  useEffect(() => {
    if (data?.plans) setPlans(data.plans);
    if (data?.durations) setDurations(data.durations);
  }, [data]);

  if (isLoading) return <div className="text-sm text-neutral-500">Loading...</div>;
  if (error || !data)
    return <div className="text-sm text-red-600">{(error as Error)?.message}</div>;

  function updatePlan(idx: number, patch: Partial<WashPlanRow>) {
    setPlans((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  function updateFeature(idx: number, fIdx: number, value: string) {
    setPlans((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, features: p.features.map((f, j) => (j === fIdx ? value : f)) } : p,
      ),
    );
  }

  function addFeature(idx: number) {
    setPlans((prev) => prev.map((p, i) => (i === idx ? { ...p, features: [...p.features, ''] } : p)));
  }

  function removeFeature(idx: number, fIdx: number) {
    setPlans((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, features: p.features.filter((_, j) => j !== fIdx) } : p,
      ),
    );
  }

  function updateDuration(months: number, patch: { save_pct?: number }) {
    setDurations((prev) => prev.map((d) => (d.months === months ? { ...d, ...patch } : d)));
  }

  async function handleSave() {
    const ok = await confirmDialog({
      title: 'Save E-Wash plans?',
      description: 'New subscriptions use these prices and features. Existing subscriptions are unaffected.',
      confirmLabel: 'Save',
    });
    if (!ok) return;
    try {
      await save.mutateAsync({ plans, durations });
      toast.success('Plans saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <Button
          onClick={handleSave}
          disabled={save.isPending}
          className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          <Save className="mr-2 h-4 w-4" />
          {save.isPending ? 'Saving...' : 'Save all'}
        </Button>
      </div>

      {plans.map((plan, idx) => (
        <div key={plan.plan_id} className="rounded-xl border border-neutral-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-neutral-900">{plan.name || plan.plan_id}</h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={plan.recommended}
                onChange={(e) => updatePlan(idx, { recommended: e.target.checked })}
                className="h-4 w-4"
              />
              Recommended
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Display name</Label>
              <Input value={plan.name} onChange={(e) => updatePlan(idx, { name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Monthly price</Label>
              <Input
                type="number"
                min={0}
                step="100"
                value={plan.price_naira}
                onChange={(e) => updatePlan(idx, { price_naira: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Tagline</Label>
              <Input
                value={plan.tagline ?? ''}
                onChange={(e) => updatePlan(idx, { tagline: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Accent colour (hex)</Label>
              <Input
                value={plan.accent ?? ''}
                onChange={(e) => updatePlan(idx, { accent: e.target.value })}
                placeholder="#255DDE"
              />
            </div>
            <div className="space-y-2">
              <Label>Monthly pickups</Label>
              <Input
                type="number"
                min={0}
                value={plan.monthly_pickups}
                onChange={(e) => updatePlan(idx, { monthly_pickups: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-2">
              <Label>Monthly items</Label>
              <Input
                type="number"
                min={0}
                value={plan.monthly_items}
                onChange={(e) => updatePlan(idx, { monthly_items: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-2">
              <Label>Max large items</Label>
              <Input
                type="number"
                min={0}
                value={plan.max_large_items}
                onChange={(e) => updatePlan(idx, { max_large_items: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="mt-4">
            <ImageUploader
              label="Plan image"
              value={plan.image_url ?? ''}
              onChange={(url) => updatePlan(idx, { image_url: url })}
              folder="plans"
            />
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <Label>Features</Label>
              <Button type="button" variant="outline" size="sm" onClick={() => addFeature(idx)}>
                <Plus className="mr-2 h-3.5 w-3.5" />
                Add feature
              </Button>
            </div>
            <div className="space-y-2">
              {plan.features.map((feature, fIdx) => (
                <div key={fIdx} className="flex items-center gap-2">
                  <Input
                    value={feature}
                    onChange={(e) => updateFeature(idx, fIdx, e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => removeFeature(idx, fIdx)}
                    className="text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {plan.features.length === 0 && (
                <p className="text-xs text-neutral-500">No features yet.</p>
              )}
            </div>
          </div>
        </div>
      ))}

      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Duration discounts
        </h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {durations.map((d) => (
            <div key={d.months} className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-700">
                {d.months} month{d.months === 1 ? '' : 's'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">
                  %
                </span>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={d.save_pct}
                  onChange={(e) => updateDuration(d.months, { save_pct: Number(e.target.value) })}
                  className="pl-7"
                  disabled={d.months === 1}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function HistoryPanel() {
  const { data, isLoading, error } = usePricing();
  if (isLoading) return <div className="text-sm text-neutral-500">Loading...</div>;
  if (error || !data)
    return <div className="text-sm text-red-600">{(error as Error)?.message}</div>;

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
            <th className="px-4 py-3">When</th>
            <th className="px-4 py-3">Change</th>
            <th className="px-4 py-3 text-right">New value</th>
            <th className="px-4 py-3">Changed by</th>
          </tr>
        </thead>
        <tbody>
          {(data.history ?? []).length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-12 text-center text-neutral-500">
                <History className="mx-auto mb-2 h-6 w-6 text-neutral-300" />
                No changes yet.
              </td>
            </tr>
          )}
          {(data.history ?? []).map((h) => (
            <tr key={h.id} className="border-b border-neutral-100 last:border-0">
              <td className="px-4 py-3 text-xs text-neutral-500 whitespace-nowrap">
                {formatDateTime(h.effective_from)}
              </td>
              <td className="px-4 py-3 capitalize text-neutral-900">
                {h.key.replace(/_/g, ' ')}
              </td>
              <td className="px-4 py-3 text-right font-medium text-neutral-900">
                {h.key.includes('percent') ? `${h.value}%` : formatNaira(h.value * 100)}
              </td>
              <td className="px-4 py-3 text-neutral-700">{h.changed_by_name ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
