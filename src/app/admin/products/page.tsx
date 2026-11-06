'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useProductsList, useDeleteProduct } from '@/lib/queries/products';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira } from '@/lib/utils';
import { FOOD_CATEGORIES } from '@/lib/admin/food-categories';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FoodVideoTag, useFoodVideoMap } from '@/components/admin/food-videos';

const PAGE_SIZE = 25;
const AVAIL_TABS = ['all', 'available', 'unavailable'] as const;
type AvailKey = (typeof AVAIL_TABS)[number];

export default function ProductsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState<AvailKey>('all');
  const [category, setCategory] = useState('');

  const videoMap = useFoodVideoMap();
  const { data, isLoading, error } = useProductsList({
    page,
    pageSize: PAGE_SIZE,
    search,
    availability,
    category,
  });

  const del = useDeleteProduct();
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totals = data?.totals ?? { available: 0, unavailable: 0 };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function onDelete(id: string, name: string) {
    const ok = await confirmDialog({
      title: `Delete "${name}"?`,
      description: 'This food item will be permanently removed. This cannot be undone.',
      confirmLabel: 'Delete food item',
      destructive: true,
    });
    if (!ok) return;
    try {
      await del.mutateAsync(id);
      toast.success('Food item deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Food</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {total} food {total === 1 ? 'item' : 'items'} (approved) · {totals.available} in stock ·{' '}
            {totals.unavailable} out of stock
          </p>
        </div>
        <Link href="/admin/products/new">
          <Button className="bg-[#E23A2E] text-white hover:bg-[#C92E23]">
            <Plus className="mr-2 h-4 w-4" />
            Add food
          </Button>
        </Link>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {AVAIL_TABS.map((s) => (
          <button
            key={s}
            onClick={() => {
              setAvailability(s);
              setPage(1);
            }}
            className={
              availability === s
                ? 'whitespace-nowrap rounded-md bg-[#0B1020] px-3 py-1.5 text-xs font-medium capitalize text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium capitalize text-neutral-600 hover:bg-neutral-100'
            }
          >
            {s}
          </button>
        ))}
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
        {['', ...FOOD_CATEGORIES].map((c) => (
          <button
            key={c || 'all'}
            onClick={() => {
              setCategory(c);
              setPage(1);
            }}
            className={
              category === c
                ? 'whitespace-nowrap rounded-md bg-[#E23A2E] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'
            }
          >
            {c || 'All categories'}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <Input
          placeholder="Search by name"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-9"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-medium uppercase tracking-wider text-neutral-500">
              <th className="px-4 py-3">Food</th>
              <th className="px-4 py-3">Store</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  Loading…
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-red-600">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {!isLoading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-neutral-500">
                  No food matches your filters.
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr
                key={p.id}
                className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {p.image_url ? (
                      <img
                        src={p.image_url}
                        alt=""
                        className="h-10 w-10 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-lg bg-neutral-100" />
                    )}
                    <div>
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="font-medium text-neutral-900 hover:text-[#E23A2E]"
                      >
                        {p.name}
                      </Link>
                      <div><FoodVideoTag videos={videoMap.get(p.id)} /></div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-neutral-700">{p.store_name ?? '—'}</td>
                <td className="px-4 py-3 text-neutral-700">{p.category ?? '—'}</td>
                <td className="px-4 py-3 text-right font-medium text-neutral-900">
                  {formatNaira(p.price * 100)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${
                      p.in_stock
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-neutral-100 text-neutral-600 ring-neutral-200'
                    }`}
                  >
                    {p.in_stock ? 'In stock' : 'Out of stock'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => onDelete(p.id, p.name)}
                    disabled={del.isPending}
                    className="text-neutral-400 hover:text-red-600"
                    aria-label="Delete product"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-neutral-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
