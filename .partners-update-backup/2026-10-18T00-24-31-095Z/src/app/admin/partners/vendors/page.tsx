'use client';

import { PartnersList } from '@/components/admin/partners-list';

export default function VendorsPage() {
  return (
    <PartnersList
      type="echop"
      title="Vendors"
      subtitle="E-Chop food partners"
    />
  );
}
