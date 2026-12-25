'use client';

import { Activity, Sparkles } from 'lucide-react';
import { Ball } from '@/types/match';
import { formatBallPill } from './ScoreboardCard';

interface FeedTabProps {
  balls: Ball[];
  isLoading: boolean;
}


export function FeedTab({ balls, isLoading }: FeedTabProps) {
  if (isLoading && balls.length === 0) {
    return (
      <div className="space-y-3" aria-label="Loading ball-by-ball feed">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="rounded-xl border border-line/90 bg-bg-surface/70 p-4 shadow-sm shadow-[0_0_8px_rgba(0,0,0,0.3)]"
            style={{ animation: 'none' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="skeleton-shimmer h-4 w-28" />
                <div className="skeleton-shimmer h-7 w-7 rounded-full" />
              </div>
            </div>
            <div className="mt-3 skeleton-shimmer h-3.5 w-5/6" />
          </div>
        ))}
      </div>
    );
  }

  if (balls.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line/90 bg-bg-deep/40 px-6 py-12 text-center shadow-[0_0_10px_rgba(0,0,0,0.4)]">
        <Activity className="mx-auto h-8 w-8 text-text-dim" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-text-primary">
          Waiting for the first delivery
        </p>
        <p className="mt-1 text-xs text-text-dim">
          Ball-by-ball updates and live AI commentary will stream here automatically.
        </p>
      </div>
    );
  }

    const orderedBalls = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <div className="space-y-3" aria-label="Ball by ball commentary feed">
      {orderedBalls.map((ball, idx) => {
        const pill = formatBallPill(ball);
        const outcomeAccent =
          ball.isWicket
            ? 'bg-rose'
            : ball.runs === 6
              ? 'bg-accent'
              : ball.runs === 4
                ? 'bg-sky'
                : ball.extraType
                  ? 'bg-sky'
                  : 'bg-line';
        return (
          <article
            key={ball.seq}
            className={`media-card relative h-full p-4 transition-all duration-200 hover:border-line/70 hover:shadow-lg hover:shadow-black/25 ${ball.isWicket
                ? 'border-rose/50 bg-rose/10 shadow-sm shadow-rose/30'
                : ball.runs === 6
                  ? 'border-accent/50 bg-accent/10 shadow-sm shadow-accent/30'
                  : ball.runs === 4 || ball.extraType
                    ? 'border-sky/50 bg-sky/10 shadow-sm shadow-sky/30'
                    : 'border-line/90 bg-bg-card'}
            `}
            style={idx === 0 || ball.isWicket || ball.runs === 6 || ball.runs === 4 ? undefined : { animation: 'feed-enter 0.28s ease-out' }}
          >
            {/* 3px outcome left accent bar */}
            <div
              className={`absolute left-0 top-4 bottom-4 w-[3px] rounded-full ${outcomeAccent} shadow-[0_0_8px CurrentColor]/40`}
              aria-hidden="true"
            />

            <div className="flex items-start justify-between gap-3 pl-2">
              <div className="min-w-0 flex-1">
                {/* Uppercase tracking metadata header */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-widest">
                  <span className="rounded bg-bg-elevated/90 px-1.5 py-0.5 font-mono font-semibold text-text-dim shadow-sm tabular-nums-strict">
                    Ball {ball.over}.{ball.ballInOver}
                  </span>
                  <span className="font-semibold text-accent-light tabular-nums-strict">
                    Inn {ball.innings} · Ov {ball.over - 1}.{ball.ballInOver}
                  </span>
                  <span className="truncate text-text-dim">
                    {ball.bowler} to {ball.striker}
                  </span>
                </div>

                {ball.commentary === null ? (
                  <div
                    className="mt-2.5 flex items-center gap-2"
                    aria-label="Generating commentary"
                  >
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 animate-pulse text-accent-light"
                      aria-hidden="true"
                    />
                    <div className="skeleton-shimmer h-3.5 w-4/5 rounded-full" />
                  </div>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-text-primary">
                    {ball.commentary}
                  </p>
                )}
              </div>

              <span
                aria-label={`Result: ${pill.label}`}
                className={`inline-flex h-9 w-11 shrink-0 items-center justify-center rounded-xl border px-2 text-sm font-bold tabular-nums-strict shadow-sm ${pill.className}`}
              >
                {pill.label}
              </span>
            </div>
          </article>
        );
      })}
    </div>
  );
}
