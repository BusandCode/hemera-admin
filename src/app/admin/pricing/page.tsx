'use client';

import { useEffect, useMemo, useState } from 'react';
import { Save, History } from 'lucide-react';
import { toast } from 'sonner';
import { usePricing, useSavePricing, PRICING_GROUPS } from '@/lib/queries/pricing';
import { confirmDialog } from '@/lib/confirm';
import { formatDateTime, formatNaira } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

type Tab = 'current' | 'history';

export default function PricingPage() {
  const { data, isLoading, error } = usePricing();
  const save = useSavePricing();

  const [tab, setTab] = useState<Tab>('current');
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
      if (!Number.isFinite(n) || n < 0) newErrors[key] = 'Enter a number ≥ 0';
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Fix the highlighted fields');
      return;
    }

    const label =
      dirtyKeys.length === 1 ? '1 price change' : `${dirtyKeys.length} price changes`;
    const ok = await confirmDialog({
      title: 'Save pricing changes?',
      description: `${label} will apply to new orders only. Existing orders keep their original amounts.`,
      confirmLabel: 'Save changes',
    });
    if (!ok) return;

    try {
      await save.mutateAsync(
        dirtyKeys.map((key) => ({ key, value: Number(edits[key]) })),
      );
      toast.success(`Saved ${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'}`);
      setEdits({});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return <div className="text-sm text-red-600">{(error as Error)?.message}</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Pricing & Fees</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Only superadmins can change these. New orders use the new values
            immediately; existing orders keep the amounts they were charged.
          </p>
        </div>
        {tab === 'current' && (
          <Button
            onClick={handleSave}
            disabled={save.isPending || dirtyKeys.length === 0}
            className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
          >
            <Save className="mr-2 h-4 w-4" />
            {save.isPending
              ? 'Saving…'
              : dirtyKeys.length > 0
                ? `Save ${dirtyKeys.length} change${dirtyKeys.length === 1 ? '' : 's'}`
                : 'Save changes'}
          </Button>
        )}
      </div>

      <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
        {(['current', 'history'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={
              tab === t
                ? 'rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium capitalize text-white'
                : 'rounded-md px-3 py-1.5 text-xs font-medium capitalize text-neutral-600 hover:bg-neutral-100'
            }
          >
            {t === 'current' ? 'Current prices' : 'Change history'}
          </button>
        ))}
      </div>

      {tab === 'current' && (
        <div className="space-y-6">
          {PRICING_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-xl border border-neutral-200 bg-white p-5"
            >
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
                {group.title}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.keys.map((item) => {
                  const value = valueFor(item.key);
                  const dirty =
                    item.key in edits &&
                    Number(edits[item.key]) !== currentMap.get(item.key);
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
                          {item.unit === 'naira' ? '₦' : item.unit === 'percent' ? '%' : ''}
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
                      {errors[item.key] && (
                        <p className="text-xs text-red-600">{errors[item.key]}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {(() => {
            const known = new Set(
              PRICING_GROUPS.flatMap((g) => g.keys.map((k) => k.key)),
            );
            const unknown = (data.current ?? []).filter((c) => !known.has(c.key));
            if (unknown.length === 0) return null;
            return (
              <div className="rounded-xl border border-neutral-200 bg-white p-5">
                <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
                  Other
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {unknown.map((c) => (
                    <div key={c.key} className="space-y-1.5">
                      <label className="block text-xs font-medium text-neutral-700 capitalize">
                        {c.key.replace(/_/g, ' ')}
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">
                          ₦
                        </span>
                        <Input
                          type="number"
                          min={0}
                          step="1"
                          value={valueFor(c.key)}
                          onChange={(e) => setEdit(c.key, e.target.value)}
                          className="pl-7"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {tab === 'history' && (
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
                    No pricing changes yet.
                  </td>
                </tr>
              )}
              {(data.history ?? []).map((h) => (
                <tr
                  key={h.id}
                  className="border-b border-neutral-100 last:border-0"
                >
                  <td className="px-4 py-3 text-xs text-neutral-500 whitespace-nowrap">
                    {formatDateTime(h.effective_from)}
                  </td>
                  <td className="px-4 py-3 capitalize text-neutral-900">
                    {h.key.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-neutral-900">
                    {h.key.includes('percent') ? `${h.value}%` : formatNaira(h.value * 100)}
                  </td>
                  <td className="px-4 py-3 text-neutral-700">
                    {h.changed_by_name ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
