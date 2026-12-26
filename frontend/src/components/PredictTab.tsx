'use client';

import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Lock, Trophy } from 'lucide-react';
import { ApiError, submitPrediction } from '@/lib/api';
import { trackEvent, type Tab } from '@/lib/analytics';
import {
  AuthState,
  Ball,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucketLabel,
  Scoreboard,
} from '@/types/match';

interface PredictTabProps {
  matchId: string;
  match: MatchSummary | null;
  scoreboard: Scoreboard | null;
  balls: Ball[];
  leaderboard: LeaderboardEntry[];
  auth: AuthState | null;
  onRequireAuth: () => void;
}

const BUCKETS: Array<{
  value: PredictionBucketLabel;
  title: string;
  hint: string;
}> = [
  { value: '0-5', title: '0–5 Runs', hint: 'Tight / Wicket over' },
  { value: '6-10', title: '6–10 Runs', hint: 'Balanced rotation' },
  { value: '11+', title: '11+ Runs', hint: 'Big boundary over' },
];

export function PredictTab({
  matchId,
  match,
  scoreboard,
  balls,
  leaderboard,
  auth,
  onRequireAuth,
}: PredictTabProps) {
  const [submittedByOver, setSubmittedByOver] = useState<
    Record<string, PredictionBucketLabel>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeInnings =
    scoreboard?.currentInnings ?? match?.currentInnings ?? 1;
  const inningsBalls = balls.filter((b) => b.innings === activeInnings);
  const latestInningsBall =
    inningsBalls.length > 0 ? inningsBalls[inningsBalls.length - 1] : null;

  const oversLimit = match?.oversLimit ?? 20;
  const legalBallsInInnings =
    scoreboard?.innings[activeInnings]?.legalBalls ?? 0;

  // Before any ball in the innings, Over 1 is open; once Over K starts, Over K+1 is the next open over.
  const currentOver = latestInningsBall?.over ?? 0;
  const targetOver = Math.min(oversLimit, currentOver + 1);
  const isFinalOverAlreadyStarted = currentOver >= oversLimit;

  const legalBallsInCurrentOver = latestInningsBall
    ? legalBallsInInnings % 6 === 0 && latestInningsBall.isLegal
      ? 6
      : legalBallsInInnings % 6
    : 0;
  const ballsUntilLock =
    currentOver === 0 ? 0 : Math.max(0, 6 - legalBallsInCurrentOver);

  const targetKey = `${activeInnings}:${targetOver}`;
  const selectedBucket = submittedByOver[targetKey];

  useEffect(() => {
    setFeedback(null);
  }, [targetKey]);

  const handlePredict = async (bucket: PredictionBucketLabel) => {
    if (!auth) {
      onRequireAuth();
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      await submitPrediction(matchId, auth.token, {
        innings: activeInnings,
        over: targetOver,
        bucket,
      });
      setSubmittedByOver((prev) => ({ ...prev, [targetKey]: bucket }));
      trackEvent({
        event: 'prediction_submitted',
        tab: 'predict' as Tab,
        innings: activeInnings,
        over: targetOver,
        bucket,
      });
      setFeedback({
        type: 'success',
        text: `Locked "${bucket}" for Innings ${activeInnings}, Over ${targetOver}!`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ type: 'error', text: err.message });
      } else {
        setFeedback({
          type: 'error',
          text: 'Could not submit prediction. Check connection.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Prediction Card */}
      <section
        aria-label="Next over prediction"
        className="broadcast-card rounded-xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent-light">
              Over Prediction Challenge
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-text-primary">
              Innings {activeInnings} · Over {targetOver}
            </h2>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber/50 bg-amber/8 px-3 py-1.5 text-[11px] font-semibold text-amber tabular-nums-strict shadow-[0_0_10px_#f59e0b]/30 animate-neon-pulse">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {isFinalOverAlreadyStarted
              ? 'All overs started'
              : currentOver === 0
                ? 'Locks on 1st ball'
                : ballsUntilLock === 0
                  ? 'Locks on next ball!'
                  : `Locks in ${ballsUntilLock} ball${ballsUntilLock > 1 ? 's' : ''} (~${ballsUntilLock * 3}s)`}
          </div>
        </div>

        <p className="mt-2.5 text-xs text-text-dim">
          Scoring: <span className="font-semibold text-accent-light">10 pts</span> exact ·{' '}
          <span className="font-semibold text-amber">3 pts</span> adjacent ·{' '}
          <span className="text-text-dim">0 pts</span> opposite
        </p>

        {selectedBucket ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-accent/50 bg-accent/8 px-4 py-3 text-xs font-semibold text-accent-light shadow-[0_0_12px_#10b981]/30">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-light" aria-hidden="true" />
            <span>
              You predicted <span className="rounded bg-accent/20 px-1.5 py-0.5 text-accent">{selectedBucket}</span>{' '}
              for Over {targetOver}. Points award automatically when the over finishes!
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {BUCKETS.map((bucket) => {
              const isLocked = isFinalOverAlreadyStarted || (selectedBucket !== undefined && submitting);
              const isSelected = selectedBucket === bucket.value;

              return (
                <button
                  key={bucket.value}
                  type="button"
                  disabled={submitting || isFinalOverAlreadyStarted}
                  onClick={() => void handlePredict(bucket.value)}
                  className={`group relative flex flex-col items-center rounded-xl px-2 py-4 text-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${isLocked
                      ? 'opacity-50 cursor-not-allowed'
                      : 'cursor-pointer hover:border-accent/80 hover:shadow-lg hover:shadow-accent/15'
                    } ${isSelected
                      ? 'border-2 border-accent bg-accent/12 text-accent-light shadow-lg shadow-accent/30 ring-1 ring-accent/40'
                      : 'border border-line/80 bg-bg-deep/95 text-text-primary hover:border-accent/60 hover:shadow-md hover:shadow-accent/10'
                    } ${isSelected && submittedByOver[targetKey] === bucket.value
                      ? 'ring-2 ring-accent ring-offset-1 ring-offset-bg-deep animate-neon-pulse'
                      : ''
                    }`}
                >
                                      <span className={`text-sm font-extrabold transition-colors duration-200 ${isSelected ? 'text-accent' : 'text-text-primary group-hover:text-accent-light'}`}>
                      {bucket.title}
                    </span>
                    <span className={`mt-0.5 text-[10px] transition-colors duration-200 ${isSelected ? 'text-accent-light' : 'text-text-dim group-hover:text-text-dim'}`}>
                      {bucket.hint}
                    </span>
                    {isSelected && submittedByOver[targetKey] === bucket.value && (
                      <CheckCircle2 className="mt-1 h-4 w-4 text-accent" aria-hidden="true" />
                    )}
                    {isLocked && !isSelected && (
                      <Lock className="mt-1 h-4 w-4 text-text-dim" aria-hidden="true" />
                    )}
                </button>
              );
            })}
          </div>
        )}

        {!auth && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-line/90 bg-bg-deep/95 py-2.5 text-xs font-semibold text-text-primary shadow-sm shadow-[0_0_8px_rgba(0,0,0,0.3)] transition hover:border-accent/70 hover:text-accent-light hover:shadow-md hover:shadow-accent/15"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Sign in to lock in your prediction
          </button>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${feedback.type === 'success'
                ? 'border-accent/40 bg-accent/10 text-accent-light'
                : 'border-rose/40 bg-rose/10 text-rose'}
            `}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Live Leaderboard */}
      <section
        aria-label="Prediction leaderboard"
        className="broadcast-card rounded-xl p-5"
      >
                  <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber" aria-hidden="true" />
            <h3 className="text-sm font-bold text-text-primary">Live Leaderboard</h3>
          </div>
          <span className="text-[11px] text-text-dim">Top 20 Fans</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center">
            <Award className="mx-auto h-6 w-6 text-text-dim" aria-hidden="true" />
            <p className="mt-2 text-xs font-medium text-text-dim">
              No leaderboard points yet
            </p>
            <p className="mt-0.5 text-[11px] text-text-dim">
              Predict an over before it starts to claim #1 on the board.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[10px] uppercase tracking-wider text-text-dim">
                  <th className="pb-2 pr-2">Rank</th>
                  <th className="pb-2 pr-2">Fan</th>
                  <th className="pb-2 pr-2 text-right">Exact</th>
                  <th className="pb-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {leaderboard.map((entry, idx) => {
                  const isMe = auth?.user.id === entry.userId;
                  return (
                    <tr
                      key={entry.userId}
                      className={isMe ? 'bg-accent/10 ring-1 ring-accent/30' : undefined}
                    >
                      <td className="py-2.5 pr-2 font-mono font-bold tabular-nums-strict text-text-dim">
                        {idx === 0 ? (
                          <span className="text-amber">#1</span>
                        ) : (
                          <span className="text-text-dim">#{idx + 1}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 font-medium text-text-primary">
                        {entry.name}
                        {isMe && (
                          <span className="ml-1.5 inline-flex items-center rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold text-accent-light shadow-sm">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums-strict text-text-dim">
                        {entry.exactHits}
                      </td>
                      <td className="py-2.5 text-right font-bold tabular-nums-strict text-accent-light">
                        {entry.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
