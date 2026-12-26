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
import { trackEvent, type Tab } from '@/lib/analytics';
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
    if (!bottomRef.current) return;
    const atBottom =
      bottomRef.current.getBoundingClientRect().top <=
      window.innerHeight - 60;
    bottomRef.current.scrollIntoView(
      { behavior: atBottom ? 'auto' : 'smooth', block: 'end' },
    );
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
      trackEvent({ event: 'chat_sent', tab: 'chat' as Tab });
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
      className="broadcast-card rounded-xl overflow-hidden shadow-[0_0_18px_rgba(16,185,129,0.12)]">
      {/* Message List */}
      <div
        className="h-[380px] media-card user relative flex flex-col p-4 shadow-[0_0_12px_rgba(16,185,129,0.08)]"
        aria-label="Live fan chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <MessageSquare className="h-8 w-8 text-text-dim" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-text-dim">
              Match chat is quiet
            </p>
            <p className="mt-1 text-xs text-text-dim">
              Share your reactions - messages are moderated live by Gemini AI.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = auth?.user.id === msg.userId;
            const accentBar = isMine
              ? 'border-amber/60'
              : 'border-line/80';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`rounded-xl px-3.5 py-2 text-sm shadow-[0_0_6px_rgba(0,0,0,0.3)] ${isMine
                      ? 'max-w-[82%] rounded-br-sm border border-accent/40 bg-accent/10 text-accent shadow-[0_0_8px_#10b981]/20'
                      : 'max-w-[82%] rounded-bl-sm border border-line bg-bg-deep/90 text-text-primary'}
                  `}
                >
                  <div className={`mb-0.5 flex items-center gap-2 text-[10px] ${accentBar} pl-2`}>
                    <span
                      className={`font-bold ${isMine ? 'text-accent-light' : 'text-sky-light'}`}
                    >
                      {msg.userName ?? 'Fan'}
                    </span>
                    <span className="text-text-dim tabular-nums-strict">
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
          className={`mx-4 mb-2 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-[0_0_12px_rgba(0,0,0,0.4)] ${toast.kind === 'rate_limit'
              ? 'border-amber/50 bg-amber/15 text-amber shadow-[0_0_10px_#f59e0b]/30'
              : 'border-rose/50 bg-rose/15 text-rose shadow-[0_0_10px_#f43f5e]/30'
          }`}
        >
          {toast.kind === 'rate_limit' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose" aria-hidden="true" />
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
        className="flex items-center gap-2 border-t border-line/95 px-4 py-3.5"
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
              className="min-w-0 flex-1 rounded-xl border border-line/90 bg-bg-deep px-3.5 py-2.5 text-sm text-text-primary placeholder-text-dim shadow-sm shadow-[0_0_6px_rgba(0,0,0,0.3)] focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            <button
              type="submit"
              disabled={sending || text.trim().length === 0}
              aria-label="Send chat message"
              className="btn-premium inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-bg-deep transition hover:bg-accent-light hover:shadow-lg hover:shadow-accent/30 disabled:cursor-not-allowed disabled:opacity-50 shadow-md shadow-accent/20 animate-neon-pulse"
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
              className="btn-premium flex w-full items-center justify-center gap-2 rounded-xl border border-line/90 bg-bg-deep/95 py-2.5 text-xs font-semibold text-text-primary transition hover:border-accent/50 hover:text-accent-light"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Sign in to join the fan chat
            </button>
        )}
      </form>
    </div>
  );
}
