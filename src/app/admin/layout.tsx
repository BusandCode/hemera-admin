import { Suspense } from 'react';
import { AdminShell } from '@/components/admin/shell';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AdminShellFallback />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

function AdminShellFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F6F4]">
      <div className="text-sm text-neutral-500">Loading dashboard…</div>
    </div>
  );
}
