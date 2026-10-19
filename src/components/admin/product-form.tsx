'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { confirmDialog } from '@/lib/confirm';
import { useProductOptions, useSaveProduct, type ProductInput } from '@/lib/queries/products';
import { FOOD_CATEGORIES } from '@/lib/admin/food-categories';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

const PREP_TIMES = [10, 15, 20, 30, 45, 60, 90];

const selectClass =
  'h-9 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-300';

export function ProductForm({
  initial,
  onSaved,
}: {
  initial: ProductInput & { id?: string };
  onSaved?: () => void;
}) {
  const router = useRouter();
  const { data: options, isLoading: optionsLoading } = useProductOptions();
  const save = useSaveProduct(initial.id);

  const [storeId, setStoreId] = useState(initial.store_id);
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  // An older product may carry a category that is no longer on the list; ask for a new one.
  const [category, setCategory] = useState(
    (FOOD_CATEGORIES as readonly string[]).includes(initial.category) ? initial.category : '',
  );
  const [price, setPrice] = useState(initial.price ? String(initial.price) : '');
  const [eta, setEta] = useState<number | null>(initial.eta_minutes ?? 20);
  const [imageUrl, setImageUrl] = useState(initial.image_url);
  const [inStock, setInStock] = useState(initial.in_stock);

  const stores = options?.stores ?? [];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await confirmDialog({
      title: "Save this product?",
      description: `${name || 'This product'} will be saved to the store menu and shown to customers if it is in stock.`,
      confirmLabel: "Save product",
    });
    if (!ok) return;
    try {
      const result = await save.mutateAsync({
        store_id: storeId,
        name,
        description,
        category,
        price: Number(price),
        in_stock: inStock,
        image_url: imageUrl,
        eta_minutes: eta,
      });
      toast.success(initial.id ? 'Product updated' : 'Product added');
      if (onSaved) onSaved();
      else {
        const newId = (result as any)?.product?.id;
        router.push(newId ? `/admin/products/${newId}` : '/admin/products');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="store">Store</Label>
          <select
            id="store"
            className={selectClass}
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            disabled={optionsLoading}
          >
            <option value="">{optionsLoading ? 'Loading stores…' : 'Choose a store'}</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.status !== 'approved' ? ` (${s.status})` : ''}
              </option>
            ))}
          </select>
          <p className="text-xs text-neutral-500">
            Customers only see products from approved stores.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="category">Category</Label>
          <select
            id="category"
            className={selectClass}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Choose a category</option>
            {FOOD_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <p className="text-xs text-neutral-500">Same categories customers see in the app.</p>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Jollof Rice & Chicken"
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe this product"
            rows={3}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="price">Price (₦)</Label>
          <Input
            id="price"
            type="number"
            min={1}
            step={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="image">Image URL</Label>
          <Input
            id="image"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://…"
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label>Preparation time</Label>
          <div className="flex flex-wrap gap-2">
            {PREP_TIMES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setEta(m)}
                className={
                  eta === m
                    ? 'rounded-full bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50'
                }
              >
                {m} min
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => setInStock(e.target.checked)}
            className="h-4 w-4 rounded border-neutral-300"
          />
          <span className="text-sm text-neutral-900">
            In stock
            <span className="ml-2 text-neutral-500">
              {inStock ? 'Customers can order it.' : 'Hidden from customers.'}
            </span>
          </span>
        </label>
      </div>

      {initial.image_url !== imageUrl && imageUrl && (
        <img src={imageUrl} alt="" className="h-32 w-32 rounded-xl object-cover" />
      )}

      <div className="flex justify-end gap-2">
        {onSaved && (
          <Button type="button" variant="outline" onClick={onSaved} disabled={save.isPending}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={save.isPending}
          className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          {save.isPending ? 'Saving…' : initial.id ? 'Save changes' : 'Add product'}
        </Button>
      </div>
    </form>
  );
}
