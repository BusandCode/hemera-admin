'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type ConversationRow = {
  user_id: string;
  user_name: string | null;
  user_email: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_sender: string | null;
  message_count: number;
  awaiting_reply: boolean;
};

export type ConversationsResponse = {
  rows: ConversationRow[];
  total: number;
  awaiting_count: number;
};

export type MessageRow = {
  id: string;
  user_id: string;
  sender: 'user' | 'agent';
  body: string;
  image_path: string | null;
  agent_name: string | null;
  created_at: string;
};

export type ConversationResponse = {
  user: {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
  };
  messages: MessageRow[];
};

export function useConversations(params: { search: string }) {
  const qs = new URLSearchParams({ search: params.search });
  return useQuery<ConversationsResponse>({
    queryKey: ['admin', 'support', 'conversations', params],
    queryFn: async () => {
      const res = await fetch(`/api/admin/support?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load conversations (${res.status})`);
      }
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useConversation(userId: string | undefined) {
  return useQuery<ConversationResponse>({
    queryKey: ['admin', 'support', 'conversation', userId],
    enabled: !!userId,
    queryFn: async () => {
      const res = await fetch(`/api/admin/support/${userId}`, { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Failed to load conversation (${res.status})`);
      }
      return res.json();
    },
  });
}

export function useSendMessage(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      const res = await fetch(`/api/admin/support/${userId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Send failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'support', 'conversation', userId] });
      qc.invalidateQueries({ queryKey: ['admin', 'support', 'conversations'] });
    },
  });
}
