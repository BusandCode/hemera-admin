'use client';

// Keeps order screens up to date by themselves: every few seconds (while the tab is open) and
// when you come back to the tab, the order data on screen is fetched again. No page reload needed.
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export function AutoRefresh({ match, every = 8000 }: { match: string[]; every?: number }) {
  const queryClient = useQueryClient();
  const key = match.join('|');

  useEffect(() => {
    const words = key.toLowerCase().split('|').filter(Boolean);
    const refresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void queryClient.invalidateQueries({
        predicate: (q) => {
          const k = JSON.stringify(q.queryKey ?? '').toLowerCase();
          return words.some((w) => k.includes(w));
        },
      });
    };
    const timer = setInterval(refresh, Math.max(3000, every));
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
    };
  }, [queryClient, key, every]);

  return null;
}
