'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Mic, MicOff, Send, Sparkles } from 'lucide-react';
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
    } catch (err) {
      if (err instanceof ApiError) {
        try {
          const payload = (err as any).responsePayload;
          if (payload?.answer) {
            answer = payload.answer;
          } else {
            answer = err.message;
          }
        } catch {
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
    <div className="rounded-2xl border border-slate-800 bg-slate-900/85 shadow-lg shadow-black/30 overflow-hidden">
      <div className="media-card assistant relative border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Ask the Match (AI)</h2>
        </div>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Grounded strictly in live match data — zero hallucinated stats.
        </p>
      </div>

      {/* Q&A Transcript */}
      <div
        className="h-[320px] space-y-3 overflow-y-auto p-3.5"
        aria-label="Ask the Match conversation"
      >
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Bot className="h-8 w-8 text-emerald-500/70" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-slate-200">
              Ask anything about the live match
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-[11px] text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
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
              className={`flex ${
                item.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed sm:text-sm shadow-sm ${
                  item.role === 'user'
                    ? 'rounded-br-sm border border-emerald-500/30 bg-emerald-500/15 text-emerald-50'
                    : 'rounded-bl-sm border border-slate-800 bg-slate-950 text-slate-100'
                }`}
              >
                {item.text}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex justify-start" aria-label="AI thinking">
            <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-950/95 px-4 py-3 text-xs text-slate-400 shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" aria-hidden="true" />
              Checking live match record...
            </div>
          </div>
        )}
      </div>

      {voiceError && (
        <div
          role="alert"
          className="mx-3.5 mb-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200"
        >
          {voiceError}
        </div>
      )}

      {/* Question Input + Voice Mic */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800 p-3"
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
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
          className={`ml-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 shadow-sm ${
            listening
              ? 'border-rose-500/60 bg-rose-500/20 text-rose-300 animate-pulse'
              : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300'
          }`}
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
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
