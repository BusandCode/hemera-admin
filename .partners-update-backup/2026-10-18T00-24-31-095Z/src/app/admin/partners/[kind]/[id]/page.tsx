'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Power, Store } from 'lucide-react';
import { toast } from 'sonner';
import { usePartner, usePartnerActions } from '@/lib/queries/partners';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export default function PartnerDetailPage() {
  const params = useParams<{ kind: string; id: string }>();
  const router = useRouter();
  const { data, isLoading, error } = usePartner(params?.id);
  const actions = usePartnerActions(params?.id ?? '');
  const [actionError, setActionError] = useState('');

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Partner not found.'}
      </div>
    );

  const { partner, categories, menu_items } = data;
  const backHref =
    partner.type === 'echop' ? '/admin/partners/vendors' : '/admin/partners/laundry';

  async function handleToggleActive() {
    setActionError('');
    const next = !partner.is_active;
    const ok = await confirmDialog({
      title: next ? 'Reactivate partner?' : 'Suspend partner?',
      description: next
        ? `"${partner.name}" will be visible to customers again.`
        : `"${partner.name}" will be hidden from customers.`,
      confirmLabel: next ? 'Reactivate' : 'Suspend',
      destructive: !next,
    });
    if (!ok) return;
    try {
      await actions.toggleActive.mutateAsync(next);
      toast.success(next ? 'Partner reactivated' : 'Partner suspended');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleToggleOpen() {
    setActionError('');
    try {
      await actions.toggleOpen.mutateAsync(!partner.open_now);
      toast.success(partner.open_now ? 'Marked closed' : 'Marked open');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  async function handleDelete() {
    const ok = await confirmDialog({
      title: 'Delete partner?',
      description: `"${partner.name}" will be permanently removed. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setActionError('');
    try {
      await actions.remove.mutateAsync();
      toast.success('Partner deleted');
      router.push(backHref);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      setActionError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {partner.logo_url ? (
              <img
                src={partner.logo_url}
                alt=""
                className="h-14 w-14 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E23A2E] text-lg font-bold text-white">
                {partner.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-xl font-semibold text-neutral-900">
                  {partner.name}
                </h1>
                <StatusPill isActive={partner.is_active} />
              </div>
              <p className="mt-1 text-sm text-neutral-500">
                {partner.type === 'echop' ? 'E-Chop vendor' : 'E-Wash partner'}
                {partner.cuisine ? ` · ${partner.cuisine}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={handleToggleOpen}
              disabled={actions.toggleOpen.isPending}
            >
              <Power className="mr-2 h-4 w-4" />
              {partner.open_now ? 'Mark closed' : 'Mark open'}
            </Button>
            <Button
              variant="outline"
              onClick={handleToggleActive}
              disabled={actions.toggleActive.isPending}
              className={
                partner.is_active
                  ? 'border-red-200 text-red-700 hover:bg-red-50'
                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
              }
            >
              {partner.is_active ? 'Suspend' : 'Reactivate'}
            </Button>
            <Button
              variant="outline"
              onClick={handleDelete}
              disabled={actions.remove.isPending}
              className="border-red-200 text-red-700 hover:bg-red-50"
            >
              Delete
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Rating">{partner.rating.toFixed(1)}</Field>
          <Field label="Reviews">{partner.review_count}</Field>
          <Field label="ETA">{partner.eta_minutes} min</Field>
          <Field label="Address">{partner.address ?? '—'}</Field>
          <Field label="State / LGA">
            {partner.lga && partner.state ? `${partner.lga}, ${partner.state}` : '—'}
          </Field>
          <Field label="Hours">{partner.hours ?? '—'}</Field>
          <Field label="Menu items">{partner.menu_item_count}</Field>
          <Field label="Open now">{partner.open_now ? 'Yes' : 'No'}</Field>
        </div>

        {partner.tagline && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500">
              Tagline
            </p>
            <p className="mt-1 text-sm text-neutral-900">{partner.tagline}</p>
          </div>
        )}
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {partner.type === 'echop' && (
        <>
          <div className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
              Categories ({categories.length})
            </h2>
            {categories.length === 0 ? (
              <p className="py-3 text-sm text-neutral-500">No categories.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {categories.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <span className="text-sm text-neutral-900">{c.title}</span>
                    <span className="text-xs text-neutral-500">
                      {c.item_count} {c.item_count === 1 ? 'item' : 'items'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500">
              Menu items ({menu_items.length})
            </h2>
            {menu_items.length === 0 ? (
              <p className="py-3 text-sm text-neutral-500">No items yet.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {menu_items.map((i) => (
                  <li
                    key={i.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <Store className="h-3.5 w-3.5 text-neutral-400" />
                      <Link
                        href={`/admin/products/${i.id}`}
                        className="text-sm text-neutral-900 hover:text-[#E23A2E]"
                      >
                        {i.name}
                      </Link>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-neutral-700">
                        {formatNaira(i.price * 100)}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${
                          i.is_available
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                            : 'bg-neutral-100 text-neutral-600 ring-neutral-200'
                        }`}
                      >
                        {i.is_available ? 'Available' : 'Hidden'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-neutral-500">{label}</p>
      <p className="mt-1 text-neutral-900">{children}</p>
    </div>
  );
}

function StatusPill({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${
        isActive
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          : 'bg-red-50 text-red-700 ring-red-200'
      }`}
    >
      {isActive ? 'Active' : 'Suspended'}
    </span>
  );
}
