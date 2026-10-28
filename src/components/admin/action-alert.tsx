'use client';

// Pop-up that tells the admin what is waiting for them (new partner sign-ups, stores and
// products to review, withdrawal requests, support chats, order alerts).
//  - Shows when the dashboard opens or is refreshed, and when something new arrives.
//  - Blocks the page until "Okay" is clicked, then goes straight to where the action is done.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellRing } from 'lucide-react';
import { startNavProgress } from '@/components/admin/nav-progress';

type Item = { key: string; count: number; title: string; message: string; href: string; cta: string };

const POLL_MS = 60_000;

export function ActionAlert() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);
  // What the admin has already been told about (key → count), so polling only pops up for new things.
  const seen = useRef<Map<string, number>>(new Map());
  const first = useRef(true);

  const check = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/pending-actions', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const body = (await res.json()) as { items?: Item[] };
      const list = body.items ?? [];
      const hasNew = list.some((i) => i.count > (seen.current.get(i.key) ?? 0));
      if (list.length && (first.current || hasNew)) {
        setItems(list);
        setOpen(true);
      }
      first.current = false;
      // Things that were dealt with drop out, so they pop up again if they come back.
      for (const k of [...seen.current.keys()]) if (!list.some((i) => i.key === k)) seen.current.delete(k);
    } catch {
      // offline: try again next time
    }
  }, []);

  useEffect(() => {
    check();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') check();
    }, POLL_MS);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
    };
  }, [check]);

  // While open: nothing else can be clicked or typed, and Escape doesn't close it.
  useEffect(() => {
    if (!open) return;
    okRef.current?.focus();
    const block = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); }
      if (e.key === 'Tab') { e.preventDefault(); okRef.current?.focus(); }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', block, true);
    return () => {
      window.removeEventListener('keydown', block, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || items.length === 0) return null;

  const main = items[0];
  const others = items.slice(1);

  const okay = () => {
    for (const i of items) seen.current.set(i.key, i.count);
    setOpen(false);
    startNavProgress();
    router.push(main.href);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="action-alert-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E23A2E]/10">
          <BellRing className="h-6 w-6 text-[#E23A2E]" />
        </div>
        <h2 id="action-alert-title" className="mt-4 text-lg font-semibold text-neutral-900">
          {main.title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">{main.message}</p>

        {others.length > 0 && (
          <div className="mt-4 rounded-xl bg-neutral-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Also waiting</p>
            <ul className="mt-1.5 space-y-1">
              {others.map((i) => (
                <li key={i.key} className="flex items-center justify-between gap-3 text-sm text-neutral-700">
                  <span>{i.title}</span>
                  <span className="rounded-full bg-[#E23A2E] px-2 py-0.5 text-[10px] font-semibold text-white">{i.count}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          ref={okRef}
          type="button"
          onClick={okay}
          className="mt-6 w-full rounded-xl bg-[#0B1020] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1C2440] focus:outline-none focus:ring-2 focus:ring-[#E23A2E]/40"
        >
          Okay — {main.cta.toLowerCase()}
        </button>
      </div>
    </div>
  );
}
