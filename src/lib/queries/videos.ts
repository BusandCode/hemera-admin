'use client';

// Thrud videos — admin hooks.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminVideo, ThrudStats, VideoSort, VideoStatus } from '@/lib/admin/videos';

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
  return body as T;
}

export function useVideos({ status, search, sort = 'newest' }: { status: 'all' | VideoStatus; search: string; sort?: VideoSort }) {
  return useQuery({
    queryKey: ['thrud-videos', status, search, sort],
    queryFn: () => api<{ rows: AdminVideo[]; counts: Record<string, number> }>(
      `/api/admin/videos?status=${status}&search=${encodeURIComponent(search)}&sort=${sort}`),
    refetchInterval: 30_000,
  });
}

export function useThrudStats() {
  return useQuery({
    queryKey: ['thrud-videos', 'stats'],
    queryFn: () => api<ThrudStats>('/api/admin/videos/stats'),
    refetchInterval: 60_000,
  });
}

export function useReviewVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'approve' | 'reject'; reason?: string }) =>
      api<{ ok: true }>(`/api/admin/videos/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, reason }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['thrud-videos'] });
    },
  });
}

export function useDeleteVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ ok: true }>(`/api/admin/videos/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['thrud-videos'] });
    },
  });
}
