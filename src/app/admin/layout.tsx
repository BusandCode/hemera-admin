import { Suspense } from 'react';
import { Loader2Icon } from 'lucide-react';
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
      <Loader2Icon
        className="size-12 animate-spin text-neutral-500"
        aria-label="Loading dashboard"
        role="status"
      />
    </div>
  );
}
