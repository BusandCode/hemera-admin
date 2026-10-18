'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ProductForm } from '@/components/admin/product-form';

export default function NewProductPage() {
  return (
    <div className="space-y-6">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to products
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Add product</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Add a menu item to an E-Chop store. It appears in the partner app and, once the store is
          approved and the item is in stock, in the customer app.
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <ProductForm
          initial={{
            store_id: '',
            name: '',
            description: '',
            category: '',
            price: 0,
            in_stock: true,
            image_url: '',
            eta_minutes: 20,
          }}
        />
      </div>
    </div>
  );
}
