'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useProductDetail } from '@/lib/queries/products';
import { ProductForm } from '@/components/admin/product-form';
import { formatNaira } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useProductDetail(params?.id);
  const [editing, setEditing] = useState(false);

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Product not found.'}
      </div>
    );

  const { product } = data;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to products
      </Link>

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">{product.name}</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {product.partner_name ?? '—'} · {product.category_title ?? 'No category'}
          </p>
        </div>
        {!editing && (
          <Button onClick={() => setEditing(true)}>Edit product</Button>
        )}
      </div>

      {editing ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <ProductForm
            initial={{
              id: product.id,
              partner_id: product.partner_id,
              category_id: product.category_id,
              name: product.name,
              description: product.description ?? '',
              price: product.price,
              rating: product.rating,
              eta_minutes: product.eta_minutes,
              image_url: product.image_url ?? '',
              is_popular: product.is_popular,
              is_available: product.is_available,
              todays_pick_order: product.todays_pick_order,
            }}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          {product.image_url && (
            <img
              src={product.image_url}
              alt={product.name}
              className="mb-4 h-48 w-48 rounded-xl object-cover"
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <Field label="Price">{formatNaira(product.price * 100)}</Field>
            <Field label="Rating">{product.rating}</Field>
            <Field label="ETA">{product.eta_minutes ?? '—'} min</Field>
            <Field label="Available">{product.is_available ? 'Yes' : 'No'}</Field>
            <Field label="Popular">{product.is_popular ? 'Yes' : 'No'}</Field>
            <Field label="Today's pick order">
              {product.todays_pick_order ?? '—'}
            </Field>
          </div>

          {product.description && (
            <div className="mt-4 border-t border-neutral-100 pt-4">
              <p className="text-xs uppercase tracking-wider text-neutral-500">
                Description
              </p>
              <p className="mt-1 text-sm text-neutral-900">{product.description}</p>
            </div>
          )}
        </div>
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
