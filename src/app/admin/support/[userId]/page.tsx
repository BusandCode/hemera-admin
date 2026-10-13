'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { ArrowLeft, Send } from 'lucide-react';
import { useConversation, useSendMessage } from '@/lib/queries/support';
import { createClient } from '@/lib/supabase/client';
import { formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function SupportConversationPage() {
  const params = useParams<{ userId: string }>();
  const { data, isLoading, error, refetch } = useConversation(params?.userId);
  const send = useSendMessage(params?.userId ?? '');

  const [draft, setDraft] = useState('');
  const [actionError, setActionError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data?.messages.length]);

  // Realtime: subscribe to new messages for this user
  useEffect(() => {
    if (!params?.userId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`support-${params.userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `user_id=eq.${params.userId}`,
        },
        () => {
          refetch();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [params?.userId, refetch]);

  async function handleSend() {
    const text = draft.trim();
    if (!text) return;
    setActionError('');
    try {
      await send.mutateAsync(text);
      setDraft('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Send failed.');
    }
  }

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Conversation not found.'}
      </div>
    );

  const { user, messages } = data;

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col gap-4">
      <Link
        href="/admin/support"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to conversations
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white px-5 py-3">
        <h1 className="text-base font-semibold text-neutral-900">
          {user.full_name ?? '—'}
        </h1>
        <p className="text-xs text-neutral-500">
          {user.email ?? '—'}
          {user.phone ? ` · ${user.phone}` : ''}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-neutral-200 bg-neutral-50 p-4">
        {messages.length === 0 && (
          <p className="py-8 text-center text-sm text-neutral-500">
            No messages in this conversation yet.
          </p>
        )}
        <div className="space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={
                m.sender === 'agent'
                  ? 'flex justify-end'
                  : 'flex justify-start'
              }
            >
              <div
                className={
                  m.sender === 'agent'
                    ? 'max-w-[70%] rounded-2xl rounded-br-sm bg-[#0B1020] px-4 py-2 text-sm text-white'
                    : 'max-w-[70%] rounded-2xl rounded-bl-sm bg-white px-4 py-2 text-sm text-neutral-900 shadow-sm'
                }
              >
                {m.sender === 'agent' && m.agent_name && (
                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-white/60">
                    {m.agent_name}
                  </p>
                )}
                {m.image_path && (
                  <Image
                    src={
                      process.env.NEXT_PUBLIC_SUPABASE_URL +
                      '/storage/v1/object/public/admin-media/' +
                      m.image_path
                    }
                    alt="attachment"
                    width={220}
                    height={220}
                    className="mb-2 rounded-lg object-cover"
                  />
                )}
                {m.body && (
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                )}
                <p
                  className={
                    m.sender === 'agent'
                      ? 'mt-1 text-[10px] text-white/60'
                      : 'mt-1 text-[10px] text-neutral-400'
                  }
                >
                  {formatDateTime(m.created_at)}
                </p>
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}

      <div className="flex gap-3 rounded-xl border border-neutral-200 bg-white p-3">
        <Textarea
          rows={2}
          placeholder="Type your reply as support…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          className="flex-1 resize-none"
        />
        <Button
          onClick={handleSend}
          disabled={send.isPending || draft.trim().length === 0}
          className="self-end bg-[#E23A2E] text-white hover:bg-[#C92E23]"
        >
          <Send className="mr-2 h-4 w-4" />
          {send.isPending ? 'Sending…' : 'Send'}
        </Button>
      </div>
    </div>
  );
}