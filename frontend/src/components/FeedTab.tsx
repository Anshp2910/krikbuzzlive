'use client';

import { Activity, Sparkles } from 'lucide-react';
import { Ball } from '@/types/match';

interface FeedTabProps {
  balls: Ball[];
  isLoading: boolean;
}

function getRunBadge(ball: Ball): { text: string; classes: string } {
  if (ball.isWicket) {
    return {
      text: 'W',
      classes: 'border-amber-500/60 bg-amber-500/20 text-amber-300',
    };
  }
  if (ball.extraType === 'WIDE') {
    return {
      text: `${ball.extras}wd`,
      classes: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    };
  }
  if (ball.extraType === 'NO_BALL') {
    return {
      text: `${ball.runs + ball.extras}nb`,
      classes: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    };
  }
  if (ball.runs === 6) {
    return {
      text: '6',
      classes: 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200',
    };
  }
  if (ball.runs === 4) {
    return {
      text: '4',
      classes: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    };
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return {
      text: '•',
      classes: 'border-slate-700 bg-slate-800 text-slate-400',
    };
  }
  return {
    text: String(ball.runs + ball.extras),
    classes: 'border-slate-700 bg-slate-800 text-slate-100',
  };
}

export function FeedTab({ balls, isLoading }: FeedTabProps) {
  if (isLoading && balls.length === 0) {
    return (
      <div className="space-y-3" aria-label="Loading ball-by-ball feed">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="animate-pulse rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-4 w-28 rounded bg-slate-800" />
                <div className="h-7 w-7 rounded-full bg-slate-800" />
              </div>
            </div>
            <div className="mt-3 h-3.5 w-5/6 rounded bg-slate-800" />
          </div>
        ))}
      </div>
    );
  }

  if (balls.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800/90 bg-slate-900/40 px-6 py-12 text-center">
        <Activity className="mx-auto h-8 w-8 text-slate-600" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-slate-200">
          Waiting for the first delivery
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Ball-by-ball updates and live AI commentary will stream here automatically.
        </p>
      </div>
    );
  }

  const orderedBalls = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <div className="space-y-3" aria-label="Ball by ball commentary feed">
      {orderedBalls.map((ball) => {
        const badge = getRunBadge(ball);
        const variant =
          ball.isWicket
            ? 'user'
            : ball.runs >= 4
              ? 'assistant'
              : 'user';
        return (
          <article
            key={ball.seq}
            className={`media-card ${variant} relative h-full rounded-2xl border p-4 transition-all duration-200 hover:border-slate-700/80 hover:shadow-md hover:shadow-black/20 ${
              ball.isWicket
                ? 'border-amber-500/40 bg-amber-950/20 shadow-sm shadow-amber-500/20'
                : ball.runs >= 4
                  ? 'border-emerald-500/40 bg-emerald-950/20 shadow-sm shadow-emerald-500/20'
                  : 'border-slate-800/90 bg-slate-900/70'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono font-semibold text-slate-300 shadow-sm">
                    #{ball.seq}
                  </span>
                  <span className="font-semibold text-emerald-400 tabular-nums">
                    Inn {ball.innings} · Ov {ball.over - 1}.{ball.ballInOver}
                  </span>
                  <span className="truncate text-slate-400">
                    {ball.bowler} to {ball.striker}
                  </span>
                </div>

                {ball.commentary === null ? (
                  <div
                    className="mt-2.5 flex items-center gap-2"
                    aria-label="Generating commentary"
                  >
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 animate-pulse text-emerald-400"
                      aria-hidden="true"
                    />
                    <div className="h-3.5 w-4/5 animate-pulse rounded-full bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800" />
                  </div>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-slate-100">
                    {ball.commentary}
                  </p>
                )}
              </div>

              <span
                aria-label={`Result: ${badge.text}`}
                className={`inline-flex h-9 w-11 shrink-0 items-center justify-center rounded-xl border px-2 text-sm font-bold tabular-nums shadow-sm ${
                  ball.isWicket
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                    : ball.runs >= 4
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                {badge.text}
              </span>
            </div>
          </article>
        );
      })}
    </div>
  );
}
