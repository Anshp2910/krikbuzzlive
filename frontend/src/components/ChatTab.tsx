'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { ApiError, sendChatMessage } from '@/lib/api';
import { AuthState, ChatMessage } from '@/types/match';

interface ChatTabProps {
  matchId: string;
  messages: ChatMessage[];
  auth: AuthState | null;
  onRequireAuth: () => void;
  onMessageSent: (message: ChatMessage) => void;
}

export function ChatTab({
  matchId,
  messages,
  auth,
  onRequireAuth,
  onMessageSent,
}: ChatTabProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{
    kind: 'rate_limit' | 'moderation' | 'error';
    title: string;
    detail?: string;
  } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!auth) {
      onRequireAuth();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setToast(null);

    try {
      const { message } = await sendChatMessage(matchId, auth.token, trimmed);
      onMessageSent(message);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setToast({
            kind: 'rate_limit',
            title: 'Slow down - Rate limit reached',
            detail: err.message,
          });
        } else if (err.status === 422) {
          setToast({
            kind: 'moderation',
            title: 'Message blocked by AI moderation',
            detail: err.reason ?? err.message,
          });
        } else {
          setToast({
            kind: 'error',
            title: err.message,
          });
        }
      } else {
        setToast({
          kind: 'error',
          title: 'Failed to send message. Check your connection.',
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
        <div
      className="broadcast-card-glow rounded-2xl border border-slate-800/95 bg-slate-900/85 shadow-2xl shadow-black/30 overflow-hidden">
      {/* Message List */}
      <div
        className="h-[380px] media-card user relative flex flex-col p-4"
        aria-label="Live fan chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessageSquare className="h-8 w-8 text-slate-600" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-slate-300">
              Match chat is quiet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Share your reactions - messages are moderated live by Gemini AI.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = auth?.user.id === msg.userId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                    isMine
                      ? 'max-w-[82%] rounded-br-sm border border-emerald-500/30 bg-emerald-500/15 text-emerald-50'
                      : 'max-w-[82%] rounded-bl-sm border border-slate-800 bg-slate-950/90 text-slate-100'
                  }`}
                >
                  <div className="mb-0.5 flex items-center gap-2 text-[10px]">
                    <span
                      className={`font-bold ${
                        isMine ? 'text-emerald-300' : 'text-sky-300'
                      }`}
                    >
                      {msg.userName ?? 'Fan'}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="break-words text-xs leading-relaxed sm:text-sm">
                    {msg.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Inline Rate-Limit / Moderation Toast */}
      {toast && (
        <div
          role="alert"
          className={`mx-4 mb-2 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-lg ${
            toast.kind === 'rate_limit'
              ? 'border-amber-500/40 bg-amber-900/30 text-amber-200'
              : 'border-rose-500/40 bg-rose-900/30 text-rose-200'
          }`}
        >
          {toast.kind === 'rate_limit' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          )}
          <div>
            <p className="font-semibold">{toast.title}</p>
            {toast.detail && (
              <p className="mt-0.5 text-[11px] opacity-90">{toast.detail}</p>
            )}
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800/95 px-4 py-3.5"
      >
        {auth ? (
          <>
            <label htmlFor="fan-chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Say something about the over..."
              className="min-w-0 flex-1 rounded-xl border border-slate-700/90 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
            <button
              type="submit"
              disabled={sending || text.trim().length === 0}
              aria-label="Send chat message"
              className="btn-premium inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 shadow-md shadow-emerald-500/20"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="btn-premium flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700/90 bg-slate-950/95 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Sign in to join the fan chat
          </button>
        )}
      </form>
    </div>
  );
}
