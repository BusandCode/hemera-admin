'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePartnersForProducts, useSaveProduct } from '@/lib/queries/products';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { ImageUploader } from '@/components/admin/image-uploader';

export type ProductFormInitial = {
  id?: string;
  partner_id: string;
  category_id: string | null;
  name: string;
  description: string;
  price: number;
  rating: number;
  eta_minutes: number | null;
  image_url: string;
  is_popular: boolean;
  is_available: boolean;
  todays_pick_order: number | null;
};

export function ProductForm({ initial }: { initial: ProductFormInitial }) {
  const router = useRouter();
  const { data: optionsData, isLoading: loadingOptions } = usePartnersForProducts();
  const save = useSaveProduct(initial.id ?? null);

  const [values, setValues] = useState<ProductFormInitial>(initial);
  const [error, setError] = useState('');

  useEffect(() => {
    setValues(initial);
  }, [initial]);

  const partners = optionsData?.partners ?? [];
  const categories = (optionsData as any)?.categories ?? [];
  const filteredCategories = categories.filter(
    (c: any) => !values.partner_id || c.partner_id === values.partner_id,
  );

  function set<K extends keyof ProductFormInitial>(key: K, val: ProductFormInitial[K]) {
    setValues((v) => ({ ...v, [key]: val }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!values.partner_id) return setError('Pick a partner.');
    if (!values.name.trim()) return setError('Product name is required.');
    if (values.price < 0) return setError('Price must be >= 0.');

    try {
      await save.mutateAsync({
        partner_id: values.partner_id,
        category_id: values.category_id,
        name: values.name.trim(),
        description: values.description,
        price: values.price,
        rating: values.rating,
        eta_minutes: values.eta_minutes,
        image_url: values.image_url,
        is_popular: values.is_popular,
        is_available: values.is_available,
        todays_pick_order: values.todays_pick_order,
      });
      router.push('/admin/products');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Partner</Label>
          <select
            value={values.partner_id}
            onChange={(e) => {
              set('partner_id', e.target.value);
              set('category_id', null);
            }}
            disabled={loadingOptions}
            className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
            required
          >
            <option value="">— Select a partner —</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label>Category</Label>
          <select
            value={values.category_id ?? ''}
            onChange={(e) => set('category_id', e.target.value || null)}
            disabled={!values.partner_id || filteredCategories.length === 0}
            className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
          >
            <option value="">
              {filteredCategories.length === 0
                ? '— No categories for this partner —'
                : '— None —'}
            </option>
            {filteredCategories.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Product name</Label>
        <Input
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          required
        />
      </div>

      <div className="space-y-2">
        <Label>Description</Label>
        <Textarea
          rows={3}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>Price (naira)</Label>
          <Input
            type="number"
            min={0}
            step="1"
            value={values.price}
            onChange={(e) => set('price', Number(e.target.value))}
            required
          />
        </div>
        <div className="space-y-2">
          <Label>Rating</Label>
          <Input
            type="number"
            min={0}
            max={5}
            step="0.1"
            value={values.rating}
            onChange={(e) => set('rating', Number(e.target.value))}
          />
        </div>
        <div className="space-y-2">
          <Label>ETA (minutes)</Label>
          <Input
            type="number"
            min={0}
            value={values.eta_minutes ?? ''}
            onChange={(e) =>
              set('eta_minutes', e.target.value === '' ? null : Number(e.target.value))
            }
          />
        </div>
      </div>

           <ImageUploader
            label="Product image"
            value={values.image_url}
            onChange={(url) => set('image_url', url)}
            folder="products"
          />

      <div className="space-y-2">
        <Label>Today's pick order (leave empty to hide from Today's Menu)</Label>
        <Input
          type="number"
          min={0}
          value={values.todays_pick_order ?? ''}
          onChange={(e) =>
            set(
              'todays_pick_order',
              e.target.value === '' ? null : Number(e.target.value),
            )
          }
        />
      </div>

      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={values.is_available}
            onChange={(e) => set('is_available', e.target.checked)}
            className="h-4 w-4"
          />
          Available
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={values.is_popular}
            onChange={(e) => set('is_popular', e.target.checked)}
            className="h-4 w-4"
          />
          Popular
        </label>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex gap-3">
        <Button
          type="submit"
          disabled={save.isPending}
          className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          {save.isPending ? 'Saving…' : initial.id ? 'Save changes' : 'Create product'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push('/admin/products')}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
