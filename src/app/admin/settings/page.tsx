'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { toast } from 'sonner';
import {
  useBanks,
  useSaveBank,
  useDeleteBank,
  useReferralSettings,
  useSaveReferralSettings,
  type BankRow,
} from '@/lib/queries/settings';
import { confirmDialog } from '@/lib/confirm';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

type Tab = 'banks' | 'referrals';
type EditingBank = {
  code: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  isNew: boolean;
} | null;

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('banks');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Global Settings</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Platform-wide configuration. Superadmin only.
        </p>
      </div>

      <div className="flex gap-1 rounded-lg border border-neutral-200 bg-white p-1">
        {(['banks', 'referrals'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={
              tab === t
                ? 'rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium capitalize text-white'
                : 'rounded-md px-3 py-1.5 text-xs font-medium capitalize text-neutral-600 hover:bg-neutral-100'
            }
          >
            {t === 'banks' ? 'Banks' : 'Referrals'}
          </button>
        ))}
      </div>

      {tab === 'banks' && <BanksPanel />}
      {tab === 'referrals' && <ReferralsPanel />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Banks
// ---------------------------------------------------------------------------

function BanksPanel() {
  const { data, isLoading, error } = useBanks();
  const save = useSaveBank();
  const del = useDeleteBank();

  const [editing, setEditing] = useState<EditingBank>(null);
  const [actionError, setActionError] = useState('');

  const rows = data?.rows ?? [];

  function startNew() {
    setEditing({
      code: '',
      name: '',
      is_active: true,
      sort_order: 999,
      isNew: true,
    });
    setActionError('');
  }

  function startEdit(b: BankRow) {
    setEditing({
      code: b.code,
      name: b.name,
      is_active: b.is_active,
      sort_order: b.sort_order,
      isNew: false,
    });
    setActionError('');
  }

  async function handleSave() {
    if (!editing) return;
    setActionError('');
    if (!editing.code.trim()) return setActionError('Code is required.');
    if (!editing.name.trim()) return setActionError('Name is required.');

    const ok = await confirmDialog({
      title: "Save these changes?",
      description: 'The update applies straight away in the apps.',
      confirmLabel: "Save",
    });
    if (!ok) return;
    try {
      await save.mutateAsync({
        ...editing,
        code: editing.code.trim(),
        name: editing.name.trim(),
      });
      toast.success(editing.isNew ? 'Bank added' : 'Bank updated');
      setEditing(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleDelete(code: string, name: string) {
    const ok = await confirmDialog({
      title: `Delete ${name}?`,
      description: 'The bank will be removed from the app. Users will no longer see it in the picker.',
      confirmLabel: 'Delete bank',
      destructive: true,
    });
    if (!ok) return;
    try {
      await del.mutateAsync(code);
      toast.success('Bank deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-neutral-500">
          {rows.length} {rows.length === 1 ? 'bank' : 'banks'}
        </p>
        <Button
          onClick={startNew}
          className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          <Plus className="mr-2 h-4 w-4" />
          Add bank
        </Button>
      </div>

      {editing && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-neutral-900">
            {editing.isNew ? 'Add bank' : `Edit "${editing.name}"`}
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input
                value={editing.code}
                onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                placeholder="044"
                disabled={!editing.isNew}
                className="font-mono"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Name</Label>
              <Input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Access Bank"
              />
            </div>
            <div className="space-y-2">
              <Label>Sort order</Label>
              <Input
                type="number"
                min={0}
                value={editing.sort_order}
                onChange={(e) =>
                  setEditing({ ...editing, sort_order: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <label className="mt-4 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={editing.is_active}
              onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
              className="h-4 w-4"
            />
            Active (visible to users)
          </label>

          {actionError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {actionError}
            </div>
          )}

          <div className="mt-5 flex gap-3">
            <Button
              onClick={handleSave}
              disabled={save.isPending}
              className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
            >
              {save.isPending ? 'Saving…' : editing.isNew ? 'Create' : 'Save'}
            </Button>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3 text-right">Sort</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-neutral-500">
                  No banks yet.
                </td>
              </tr>
            )}
            {rows.map((b) => (
              <tr
                key={b.code}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <button
                    onClick={() => startEdit(b)}
                    className="font-mono font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {b.code}
                  </button>
                </td>
                <td className="px-4 py-3 text-neutral-900">{b.name}</td>
                <td className="px-4 py-3 text-right text-neutral-500">
                  {b.sort_order}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${
                      b.is_active
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-neutral-100 text-neutral-600 ring-neutral-200'
                    }`}
                  >
                    {b.is_active ? 'Active' : 'Hidden'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => handleDelete(b.code, b.name)}
                    disabled={del.isPending}
                    className="text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Referrals
// ---------------------------------------------------------------------------

function ReferralsPanel() {
  const { data, isLoading, error } = useReferralSettings();
  const save = useSaveReferralSettings();

  const [foodDiscount, setFoodDiscount] = useState('');
  const [laundryPercent, setLaundryPercent] = useState('');

  useEffect(() => {
    if (data) {
      setFoodDiscount(String(data.food_discount));
      setLaundryPercent(String(data.laundry_percent));
    }
  }, [data]);

  async function handleSave() {
    const food = Number(foodDiscount);
    const laundry = Number(laundryPercent);
    if (!Number.isFinite(food) || food < 0) {
      return toast.error('Food discount must be ≥ 0');
    }
    if (!Number.isFinite(laundry) || laundry < 0 || laundry > 100) {
      return toast.error('Laundry percent must be 0–100');
    }

    const ok = await confirmDialog({
      title: 'Save referral settings?',
      description: 'New referrals will use these values immediately.',
      confirmLabel: 'Save',
    });
    if (!ok) return;

    try {
      await save.mutateAsync({ food_discount: food, laundry_percent: laundry });
      toast.success('Referral settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error)
    return <div className="text-sm text-red-600">{(error as Error).message}</div>;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500">
          Referral rewards
        </h2>
        <p className="mb-4 text-sm text-neutral-500">
          When a referred friend completes their first order, the referrer chooses
          one of the rewards below.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Food discount (naira)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">
                ₦
              </span>
              <Input
                type="number"
                min={0}
                step="100"
                value={foodDiscount}
                onChange={(e) => setFoodDiscount(e.target.value)}
                className="pl-7"
              />
            </div>
            <p className="text-xs text-neutral-500">
              Applied at checkout, up to the cart subtotal.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Laundry referral discount</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">
                %
              </span>
              <Input
                type="number"
                min={0}
                max={100}
                step="1"
                value={laundryPercent}
                onChange={(e) => setLaundryPercent(e.target.value)}
                className="pl-7"
              />
            </div>
            <p className="text-xs text-neutral-500">
              Applied to the laundry subscription subtotal.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <Button
            onClick={handleSave}
            disabled={save.isPending}
            className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
          >
            <Save className="mr-2 h-4 w-4" />
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}
