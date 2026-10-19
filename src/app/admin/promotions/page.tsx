'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  usePromos,
  useSavePromo,
  useDeletePromo,
  type PromoRow,
} from '@/lib/queries/notifications';
import { confirmDialog } from '@/lib/confirm';
import { formatDateTime } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

type Editing = {
  code: string;
  percent: number;
  label: string;
  is_active: boolean;
  max_uses: number | null;
  expires_at: string | null;
  isNew: boolean;
} | null;

export default function PromotionsPage() {
  const { data, isLoading, error } = usePromos();
  const save = useSavePromo();
  const del = useDeletePromo();

  const [editing, setEditing] = useState<Editing>(null);
  const [actionError, setActionError] = useState('');

  const rows = data?.rows ?? [];

  function startNew() {
    setEditing({
      code: '',
      percent: 10,
      label: '',
      is_active: true,
      max_uses: null,
      expires_at: null,
      isNew: true,
    });
    setActionError('');
  }

  function startEdit(p: PromoRow) {
    setEditing({
      code: p.code,
      percent: p.percent,
      label: p.label,
      is_active: p.is_active,
      max_uses: p.max_uses,
      expires_at: p.expires_at,
      isNew: false,
    });
    setActionError('');
  }

  async function handleSave() {
    if (!editing) return;
    setActionError('');
    if (!editing.code.trim()) return setActionError('Code is required.');
    if (editing.percent < 1 || editing.percent > 100)
      return setActionError('Percent must be 1–100.');

    const ok = await confirmDialog({
      title: "Save this promo code?",
      description: `${editing.code.trim().toUpperCase()} will give ${editing.percent}% off. Customers can use it straight away if it is active.`,
      confirmLabel: "Save code",
    });
    if (!ok) return;
    try {
      await save.mutateAsync({
        ...editing,
        code: editing.code.trim().toUpperCase(),
      });
      toast.success(editing.isNew ? 'Promo code created' : 'Promo code updated');
      setEditing(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleDelete(code: string) {
    const ok = await confirmDialog({
      title: `Delete "${code}"?`,
      description: 'This promo code will be removed. Users can no longer redeem it.',
      confirmLabel: 'Delete code',
      destructive: true,
    });
    if (!ok) return;
    try {
      await del.mutateAsync(code);
      toast.success('Promo code deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/notifications"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to campaigns
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Promo codes</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {rows.length} {rows.length === 1 ? 'code' : 'codes'}
          </p>
        </div>
        <Button
          onClick={startNew}
          className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          <Plus className="mr-2 h-4 w-4" />
          New code
        </Button>
      </div>

      {editing && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-neutral-900">
            {editing.isNew ? 'Create promo code' : `Edit "${editing.code}"`}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input
                value={editing.code}
                onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                placeholder="CHOP20"
                disabled={!editing.isNew}
              />
            </div>
            <div className="space-y-2">
              <Label>Percent off</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={editing.percent}
                onChange={(e) => setEditing({ ...editing, percent: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Label</Label>
              <Input
                value={editing.label}
                onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                placeholder="e.g. General offer"
              />
            </div>
            <div className="space-y-2">
              <Label>Max uses (empty = unlimited)</Label>
              <Input
                type="number"
                min={1}
                value={editing.max_uses ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    max_uses: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Expires at (empty = never)</Label>
              <Input
                type="datetime-local"
                value={editing.expires_at ? editing.expires_at.slice(0, 16) : ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    expires_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                  })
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
            Active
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
              {save.isPending ? 'Saving…' : editing.isNew ? 'Create' : 'Save changes'}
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
              <th className="px-4 py-3">Label</th>
              <th className="px-4 py-3 text-right">Percent</th>
              <th className="px-4 py-3 text-right">Uses</th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3">Expires</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                  No promo codes yet.
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr
                key={p.code}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <button
                    onClick={() => startEdit(p)}
                    className="font-mono font-medium text-neutral-900 hover:text-[#E23A2E]"
                  >
                    {p.code}
                  </button>
                </td>
                <td className="px-4 py-3 text-neutral-700">{p.label || '—'}</td>
                <td className="px-4 py-3 text-right text-neutral-900">{p.percent}%</td>
                <td className="px-4 py-3 text-right text-neutral-700">
                  {p.used_count}
                  {p.max_uses != null && ` / ${p.max_uses}`}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${
                      p.is_active
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-neutral-100 text-neutral-600 ring-neutral-200'
                    }`}
                  >
                    {p.is_active ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-neutral-500">
                  {p.expires_at ? formatDateTime(p.expires_at) : '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => handleDelete(p.code)}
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
