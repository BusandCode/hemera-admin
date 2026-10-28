// Shown instantly while an admin page is opening.
export default function Loading() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 border-t-[#E23A2E]" />
      <p className="text-sm text-neutral-500">Loading…</p>
    </div>
  );
}
