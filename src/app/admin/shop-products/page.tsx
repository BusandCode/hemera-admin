'use client';

// Our Products: what Hemera sells in the customer app (Services → Our Products).
// Only products added here show in the shop. Hidden products stay saved but customers can't see them.
import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, ImagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { formatNaira } from '@/lib/utils';
import type { ShopProduct } from '@/lib/admin/shop';
import { uploadShopImage, useDeleteShopProduct, useSaveShopProduct, useShopProducts, type ShopProductInput } from '@/lib/queries/shop';

type Tab = 'all' | 'live' | 'hidden' | 'out';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'hidden', label: 'Hidden' },
  { key: 'out', label: 'Out of stock' },
];
const isOut = (p: ShopProduct) => !p.in_stock || (p.stock_qty !== null && p.stock_qty <= 0);

export default function ShopProductsPage() {
  const { data, isLoading, error } = useShopProducts();
  const save = useSaveShopProduct();
  const del = useDeleteShopProduct();
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ShopProduct | 'new' | null>(null);

  const all = data?.rows ?? [];
  const counts = {
    all: all.length,
    live: all.filter((p) => p.is_active && !isOut(p)).length,
    hidden: all.filter((p) => !p.is_active).length,
    out: all.filter((p) => isOut(p)).length,
  };
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((p) =>
      (tab === 'all' || (tab === 'live' && p.is_active && !isOut(p)) || (tab === 'hidden' && !p.is_active) || (tab === 'out' && isOut(p))) &&
      (!q || [p.name, p.category, p.description].some((v) => String(v ?? '').toLowerCase().includes(q))),
    );
  }, [all, tab, search]);

  async function toggleLive(p: ShopProduct) {
    try {
      await save.mutateAsync({ id: p.id, input: { is_active: !p.is_active } });
      toast.success(p.is_active ? `${p.name} hidden from customers` : `${p.name} is live`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update.');
    }
  }

  async function remove(p: ShopProduct) {
    const ok = await confirmDialog({
      title: `Delete "${p.name}"?`,
      description: 'It is removed from the shop. Past orders keep their copy of it. To keep it but stop selling, use Hide instead.',
      confirmLabel: 'Delete product',
      destructive: true,
    });
    if (!ok) return;
    try {
      await del.mutateAsync(p.id);
      toast.success('Product deleted');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Our Products</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Hemera’s own products in the customer app. {counts.live} live · {counts.hidden} hidden · {counts.out} out of stock
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/shop-orders" className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
            Orders
          </Link>
          <button type="button" onClick={() => setEditing('new')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B1020] px-4 py-2 text-sm font-medium text-white hover:bg-[#1C2440]">
            <Plus className="h-4 w-4" /> Add product
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex gap-1 overflow-x-auto rounded-lg border border-neutral-200 bg-white p-1">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={tab === t.key
                ? 'whitespace-nowrap rounded-md bg-[#E23A2E] px-3 py-1.5 text-xs font-medium text-white'
                : 'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100'}>
              {t.label} <span className="ml-1 opacity-70">{counts[t.key]}</span>
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products"
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-neutral-400" />
        </div>
      </div>

      {isLoading && <p className="text-sm text-neutral-500">Loading…</p>}
      {error && <p className="text-sm text-red-600">{(error as Error).message}</p>}
      {!isLoading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
          {all.length === 0 ? 'No products yet. Add the first one — it shows in the customer app straight away.' : 'No products match.'}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {rows.map((p) => (
          <div key={p.id} className={`overflow-hidden rounded-xl border bg-white ${p.is_active ? 'border-neutral-200' : 'border-dashed border-neutral-300 opacity-75'}`}>
            <div className="relative aspect-square bg-neutral-100">
              {p.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-neutral-400">No photo</div>
              )}
              <div className="absolute left-2 top-2 flex gap-1">
                {!p.is_active && <span className="rounded-full bg-neutral-900/80 px-2 py-0.5 text-[11px] font-medium text-white">Hidden</span>}
                {isOut(p) && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white">Out of stock</span>}
              </div>
            </div>
            <div className="p-3">
              <p className="font-medium text-neutral-900">{p.name}</p>
              {p.category && <p className="text-xs text-neutral-500">{p.category}</p>}
              {p.description && <p className="mt-1 line-clamp-2 text-xs text-neutral-600">{p.description}</p>}
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-neutral-900">{formatNaira(p.price_kobo)}</span>
                <span className="text-xs text-neutral-500">{p.stock_qty === null ? 'Stock not counted' : `${p.stock_qty} in stock`}</span>
              </div>
              <div className="mt-3 flex gap-1.5">
                <button type="button" onClick={() => setEditing(p)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-neutral-200 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button type="button" onClick={() => toggleLive(p)} disabled={save.isPending}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-neutral-200 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">
                  {p.is_active ? <><EyeOff className="h-3.5 w-3.5" /> Hide</> : <><Eye className="h-3.5 w-3.5" /> Show</>}
                </button>
                <button type="button" onClick={() => remove(p)} aria-label="Delete"
                  className="inline-flex items-center justify-center rounded-lg border border-red-200 px-2 text-red-600 hover:bg-red-50">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ProductForm({ product, onClose }: { product: ShopProduct | null; onClose: () => void }) {
  const save = useSaveShopProduct();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [category, setCategory] = useState(product?.category ?? '');
  const [price, setPrice] = useState(product ? String(product.price_kobo / 100) : '');
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? '');
  const [countStock, setCountStock] = useState(product ? product.stock_qty !== null : false);
  const [stock, setStock] = useState(product?.stock_qty !== null && product?.stock_qty !== undefined ? String(product.stock_qty) : '');
  const [inStock, setInStock] = useState(product?.in_stock ?? true);
  const [live, setLive] = useState(product?.is_active ?? true);
  const [uploading, setUploading] = useState(false);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setUploading(true);
    try {
      setImageUrl(await uploadShopImage(f));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const input: ShopProductInput = {
      name: name.trim(),
      description: description.trim() || null,
      category: category.trim() || null,
      price: Number(price),
      image_url: imageUrl || null,
      in_stock: inStock,
      stock_qty: countStock ? (stock === '' ? 0 : Number(stock)) : null,
      is_active: live,
    };
    try {
      await save.mutateAsync({ id: product?.id, input });
      toast.success(product ? 'Product saved' : live ? 'Product added. It is live in the app.' : 'Product added (hidden).');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-neutral-900">{product ? 'Edit product' : 'Add product'}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-5 space-y-4 text-sm">
          <div>
            <p className="mb-1.5 font-medium text-neutral-800">Photo</p>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
              className="flex aspect-square w-40 items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-300 bg-neutral-50 hover:border-neutral-400">
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-xs text-neutral-500"><ImagePlus className="h-5 w-5" />{uploading ? 'Uploading…' : 'Upload photo'}</span>
              )}
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            {imageUrl && (
              <div className="mt-1 flex gap-3 text-xs">
                <button type="button" className="text-[#E23A2E]" onClick={() => fileRef.current?.click()}>{uploading ? 'Uploading…' : 'Change'}</button>
                <button type="button" className="text-neutral-500" onClick={() => setImageUrl('')}>Remove</button>
              </div>
            )}
          </div>
          <Field label="Name">
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} placeholder="Product name" />
          </Field>
          <Field label="Description">
            <textarea rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={INPUT} placeholder="What it is, size, colour…" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (₦)">
              <input required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} className={INPUT} placeholder="15000" />
            </Field>
            <Field label="Category (optional)">
              <input value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT} placeholder="e.g. Kitchen, Beauty" />
            </Field>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={countStock} onChange={(e) => setCountStock(e.target.checked)} className="h-4 w-4" />
            <span className="text-neutral-800">Count stock</span>
          </label>
          {countStock ? (
            <Field label="Quantity in stock">
              <input inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ''))} className={INPUT} placeholder="10" />
            </Field>
          ) : (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="h-4 w-4" />
              <span className="text-neutral-800">In stock</span>
            </label>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} className="h-4 w-4" />
            <span className="text-neutral-800">Show in the customer app</span>
          </label>
        </div>

        <div className="mt-auto flex gap-2 pt-6">
          <button type="submit" disabled={save.isPending || uploading}
            className="flex-1 rounded-lg bg-[#0B1020] py-2.5 text-sm font-semibold text-white hover:bg-[#1C2440] disabled:opacity-50">
            {save.isPending ? 'Saving…' : product ? 'Save changes' : 'Add product'}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border border-neutral-200 px-4 text-sm text-neutral-600">Cancel</button>
        </div>
      </form>
    </div>
  );
}

const INPUT = 'w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-medium text-neutral-800">{label}</span>
      {children}
    </label>
  );
}
