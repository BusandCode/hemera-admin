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
          Create a new menu item for an E-Chop partner.
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <ProductForm
          initial={{
            partner_id: '',
            category_id: null,
            name: '',
            description: '',
            price: 0,
            rating: 4.5,
            eta_minutes: 30,
            image_url: '',
            is_popular: false,
            is_available: true,
            todays_pick_order: null,
          }}
        />
      </div>
    </div>
  );
}
