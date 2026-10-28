'use client';

// Feedback while a page is opening: a red bar across the top and a small "Loading…" pill.
// Starts the moment a link (menu item, row, button link) is clicked and stops when the new
// page is shown, so a click never looks like nothing happened.
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** Call before router.push(...) in code so the bar shows for those too. */
export function startNavProgress() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('hemera:navigate'));
}

export function NavProgress() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);

  // New page shown → stop.
  useEffect(() => {
    setActive(false);
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.('a');
      if (!a) return;
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      setActive(true);
    };
    const onStart = () => setActive(true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('hemera:navigate', onStart);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('hemera:navigate', onStart);
    };
  }, []);

  // Never stay stuck (e.g. the page failed to open).
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setActive(false), 15000);
    return () => clearTimeout(t);
  }, [active]);

  if (!active) return null;

  return (
    <>
      <style>{`@keyframes hemera-nav-bar { 0% { transform: translateX(-100%); } 100% { transform: translateX(350%); } }`}</style>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[120] h-[3px] overflow-hidden bg-[#E23A2E]/15">
        <div className="h-full w-1/3 bg-[#E23A2E]" style={{ animation: 'hemera-nav-bar 1s ease-in-out infinite' }} />
      </div>
      <div className="pointer-events-none fixed bottom-4 right-4 z-[120] flex items-center gap-2 rounded-full bg-[#0B1020] px-3 py-1.5 text-xs font-medium text-white shadow-lg">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        Loading…
      </div>
    </>
  );
}
