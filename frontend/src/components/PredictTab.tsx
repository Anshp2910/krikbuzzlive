'use client';

import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Lock, Trophy } from 'lucide-react';
import { ApiError, submitPrediction } from '@/lib/api';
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
        className="broadcast-card-glow rounded-2xl border border-slate-800/95 bg-slate-900/95 p-5 shadow-2xl shadow-black/30"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Over Prediction Challenge
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-white">
              Innings {activeInnings} · Over {targetOver}
            </h2>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-300 tabular-nums shadow-sm">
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

        <p className="mt-2.5 text-xs text-slate-400">
          Scoring: <span className="font-semibold text-emerald-300">10 pts</span> exact ·{' '}
          <span className="font-semibold text-amber-300">3 pts</span> adjacent ·{' '}
          <span className="text-slate-400">0 pts</span> opposite
        </p>

        {selectedBucket ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 bg-emerald-950/20 px-4 py-3 text-xs font-semibold text-emerald-200 shadow-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>
              You predicted <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">{selectedBucket}</span>{' '}
              for Over {targetOver}. Points award automatically when the over finishes!
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {BUCKETS.map((bucket) => (
              <button
                key={bucket.value}
                type="button"
                disabled={submitting || isFinalOverAlreadyStarted}
                onClick={() => void handlePredict(bucket.value)}
                className="group relative flex flex-col items-center rounded-xl border border-slate-700/80 bg-slate-950/95 px-2 py-4 text-center transition-all duration-200 hover:border-emerald-500/80 hover:bg-emerald-500/15 hover:shadow-md hover:shadow-emerald-500/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/70 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="text-sm font-extrabold text-white group-hover:text-emerald-300 transition-colors duration-200">
                  {bucket.title}
                </span>
                <span className="mt-0.5 text-[10px] text-slate-500 group-hover:text-slate-400">
                  {bucket.hint}
                </span>
              </button>
            ))}
          </div>
        )}

        {!auth && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700/90 bg-slate-950/95 py-2.5 text-xs font-semibold text-slate-200 shadow-sm transition hover:border-emerald-500/60 hover:text-emerald-300"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Sign in to lock in your prediction
          </button>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
              feedback.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Live Leaderboard */}
      <section
        aria-label="Prediction leaderboard"
        className="broadcast-card-glow rounded-2xl border border-slate-800/95 bg-slate-900/85 p-5 shadow-2xl shadow-black/20"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-white">Live Leaderboard</h3>
          </div>
          <span className="text-[11px] text-slate-400">Top 20 Fans</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 px-4 py-8 text-center">
            <Award className="mx-auto h-6 w-6 text-slate-600" aria-hidden="true" />
            <p className="mt-2 text-xs font-medium text-slate-300">
              No leaderboard points yet
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Predict an over before it starts to claim #1 on the board.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="pb-2 pr-2">Rank</th>
                  <th className="pb-2 pr-2">Fan</th>
                  <th className="pb-2 pr-2 text-right">Exact</th>
                  <th className="pb-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {leaderboard.map((entry, idx) => {
                  const isMe = auth?.user.id === entry.userId;
                  return (
                    <tr
                      key={entry.userId}
                      className={isMe ? 'bg-emerald-500/10' : undefined}
                    >
                      <td className="py-2.5 pr-2 font-mono font-bold tabular-nums text-slate-300">
                        {idx === 0 ? (
                          <span className="text-amber-400">#1</span>
                        ) : (
                          `#${idx + 1}`
                        )}
                      </td>
                      <td className="py-2.5 pr-2 font-medium text-slate-100">
                        {entry.name}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums text-slate-400">
                        {entry.exactHits}
                      </td>
                      <td className="py-2.5 text-right font-bold tabular-nums text-emerald-400">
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
