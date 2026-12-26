'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { trackEvent, type Tab } from '@/lib/analytics';
import { ApiError, askMatch } from '@/lib/api';

interface AskAiTabProps {
  matchId: string;
}

interface QaItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const QUICK_QUESTIONS = [
  'What is the current score and run rate?',
  'Who are the top scorers so far?',
  'Which bowler has the best figures?',
];

export function AskAiTab({ matchId }: AskAiTabProps) {
  const [question, setQuestion] = useState('');
  const [items, setItems] = useState<QaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || loading) return;

    const userMsg: QaItem = {
      id: `q-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setItems((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);
    setVoiceError(null);

    let answer: string | undefined;
    try {
      const payload = await askMatch(matchId, trimmed);
      answer = payload?.answer ?? '';
      trackEvent({
        event: 'ai_asked',
        tab: 'ask' as Tab,
        questionLen: trimmed.length,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 504) {
          answer = 'The AI service did not reply in time. Try your question again.';
        } else if (err.status >= 500) {
          answer = 'The AI service is unavailable right now. Please try again in a moment.';
        } else {
          answer = err.message;
        }
      } else {
        answer = 'Unable to reach Krikbuzz AI right now.';
      }
    } finally {
      if ((answer as string).trim().length === 0) {
        answer = 'I do not have enough data in the current match record to answer that.';
      }
      setItems((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: answer as string },
      ]);
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceError('Voice input is not supported in this browser.');
      return;
    }

    setVoiceError(null);
    const recognition = new SpeechCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setQuestion(transcript);
      }
    };
    recognition.onerror = (event) => {
      setVoiceError(`Voice input error: ${event.error}`);
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <div className="broadcast-card rounded-xl overflow-hidden shadow-[0_0_18px_rgba(16,185,129,0.12)]">
      <div className="media-card assistant relative border-b border-line/95 px-4 py-3.5 shadow-[0_0_10px_rgba(0,0,0,0.3)]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent-light" aria-hidden="true" />
          <h2 className="text-sm font-bold text-text-primary">Ask the Match (AI)</h2>
        </div>
        <p className="mt-0.5 text-[11px] text-text-dim">
          Grounded strictly in live match data — zero hallucinated stats.
        </p>
      </div>

      {/* Q&A Transcript */}
            <div className="h-[320px] space-y-3 overflow-y-auto p-3.5"
        aria-label="Ask the Match conversation"
      >
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Bot className="h-8 w-8 text-accent/70" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-text-primary">
              Ask anything about the live match
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="rounded-full border border-line/90 bg-bg-deep/95 px-3.5 py-1.5 text-[11px] text-text-dim transition hover:border-accent/60 hover:text-accent-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed sm:text-sm shadow-[0_0_6px_rgba(0,0,0,0.3)] ${item.role === 'user'
                  ? 'rounded-br-sm border border-accent/40 bg-accent/10 text-accent shadow-[0_0_8px_#10b981]/20'
                  : 'rounded-bl-sm border border-line/95 bg-bg-deep text-text-primary'}
                `}
              >
                {item.text}
              </div>
              {item.role === 'assistant' && (
                <div className="ml-2 shrink-0" aria-hidden="true">
                  <Bot className="h-3.5 w-3.5 text-accent-light" />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex justify-start" aria-label="AI thinking">
            <div className="flex items-center gap-2 rounded-xl rounded-bl-sm border border-line/95 bg-bg-deep/95 px-4 py-3 text-xs text-text-dim shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-light" aria-hidden="true" />
              Checking live match record...
            </div>
          </div>
        )}</div>

      {voiceError && (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-xl border border-amber/40 bg-amber/10 px-3.5 py-1.5 text-[11px] text-amber"
        >
          {voiceError}
        </div>
      )}

      {/* Question Input + Voice Mic */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-line/95 p-3.5"
      >
        <label htmlFor="ask-ai-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-ai-input"
          type="text"
          maxLength={500}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={
            listening ? 'Listening... speak your question' : 'Ask about runs, batters, bowlers...'
          }
          className="min-w-0 flex-1 rounded-xl border border-line/90 bg-bg-deep px-3.5 py-2.5 text-sm text-text-primary placeholder-text-dim focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />

        <button
          type="button"
          onClick={toggleVoice}
          disabled={!speechSupported}
          title={
            speechSupported
              ? listening
                ? 'Stop voice input'
                : 'Ask with voice'
              : 'Voice input unsupported in this browser'
          }
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          aria-pressed={listening}
          className={`ml-2 btn-premium inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 shadow-sm ${listening
              ? 'border-rose/70 bg-rose/15 text-rose animate-glitch shadow-[0_0_10px_#f43f5e]/30'
              : 'border-line/90 bg-bg-deep text-text-dim hover:border-accent/60 hover:text-accent-light hover:shadow-md hover:shadow-accent/15'}
          `}
        >
          {listening ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="submit"
          disabled={loading || question.trim().length === 0}
          aria-label="Submit question"
          className="btn-premium inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-bg-deep transition hover:bg-accent-light hover:shadow-lg hover:shadow-accent/30 disabled:cursor-not-allowed disabled:opacity-50 shadow-md shadow-accent/20 animate-neon-pulse"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
