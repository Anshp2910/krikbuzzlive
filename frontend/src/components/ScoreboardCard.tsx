'use client';

import { LogIn, LogOut, Play, Shield, Sparkles, UserCheck } from 'lucide-react';
import {
  AuthState,
  Ball,
  InningsSummaryItem,
  MatchSummary,
  Scoreboard,
  WsConnectionStatus,
} from '@/types/match';
import { StatusPill } from './StatusPill';

interface ScoreboardCardProps {
  status: WsConnectionStatus;
  isLoading: boolean;
  match: MatchSummary | null;
  scoreboard: Scoreboard | null;
  balls: Ball[];
  inningsSummaries: InningsSummaryItem[];
  lastCachedAt: string | null;
  auth: AuthState | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSimulateBall?: () => void;
  simulating?: boolean;
}

function formatBallPill(ball: Ball): { label: string; className: string } {
  if (ball.isWicket) {
    return {
      label: 'W',
      className:
        'border-amber-500/60 bg-amber-500/20 text-amber-300 font-bold',
    };
  }
  if (ball.extraType === 'WIDE') {
    return {
      label: 'WD',
      className: 'border-sky-500/40 bg-sky-500/15 text-sky-300 font-semibold',
    };
  }
  if (ball.extraType === 'NO_BALL') {
    return {
      label: 'NB',
      className: 'border-sky-500/40 bg-sky-500/15 text-sky-300 font-semibold',
    };
  }
  if (ball.runs === 6) {
    return {
      label: '6',
      className:
        'border-emerald-400/60 bg-emerald-500/25 text-emerald-200 font-bold',
    };
  }
  if (ball.runs === 4) {
    return {
      label: '4',
      className:
        'border-amber-400/50 bg-amber-500/20 text-amber-200 font-bold',
    };
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return {
      label: '\u2022',
      className: 'border-slate-700 bg-slate-800/80 text-slate-400',
    };
  }
  const total = ball.runs + ball.extras;
  return {
    label: String(total),
    className: 'border-slate-700 bg-slate-800 text-slate-100 font-medium',
  };
}

function formatBowlerOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function ScoreboardCard({
  status,
  isLoading,
  match,
  scoreboard,
  balls,
  inningsSummaries,
  lastCachedAt,
  auth,
  onOpenAuth,
  onLogout,
  onSimulateBall,
  simulating = false,
}: ScoreboardCardProps) {
  const activeInnings =
    scoreboard?.currentInnings ?? match?.currentInnings ?? 1;
  const activeStats = scoreboard?.innings[activeInnings];
  const firstInningsStats = scoreboard?.innings[1];

  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentOverNumber = latestBall?.over ?? 1;
  const thisOverBalls = balls.filter(
    (b) => b.innings === activeInnings && b.over === currentOverNumber,
  );

  const teamA = match?.teamA ?? 'Mumbai Mavericks';
  const teamB = match?.teamB ?? 'Chennai Chargers';
  const battingTeam = activeInnings === 1 ? teamA : teamB;
  const bowlingTeam = activeInnings === 1 ? teamB : teamA;

  const strikerName = latestBall?.striker ?? 'Waiting for strike';
  const nonStrikerName = latestBall?.nonStriker ?? '-';
  const bowlerName = latestBall?.bowler ?? '-';

  const strikerStats = activeStats?.battingStats[strikerName];
  const nonStrikerStats = activeStats?.battingStats[nonStrikerName];
  const bowlerStats = activeStats?.bowlingStats[bowlerName];

  const latestSummary =
    inningsSummaries.length > 0
      ? inningsSummaries[inningsSummaries.length - 1]
      : null;

  return (
    <header className="broadcast-frame sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-xl shadow-2xl shadow-black/30">
      <div className="mx-auto max-w-2xl px-4 pb-4 pt-4 sm:px-6">
        {/* Top Broadcast Utility Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 shadow-sm shadow-emerald-500/10">
                <div className="h-3 w-3 rounded-full bg-emerald-400 opacity-70" />
                <div className="h-1 w-3 rounded-full bg-emerald-400/50 translate-y-1" />
              </div>
              <span className="text-lg font-black tracking-tight text-white sm:text-xl">
                KRIK<span className="text-gradient-emerald">BUZZ</span>
              </span>
            </div>
            <StatusPill status={status} />
          </div>

          <div className="flex items-center gap-2">
            {auth?.user.role === 'ADMIN' && onSimulateBall && (
              <button
                type="button"
                onClick={onSimulateBall}
                disabled={simulating}
                aria-label="Simulate next ball"
                className="btn-premium inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-300 shadow-md shadow-amber-500/10 transition hover:bg-amber-500/25 hover:shadow-lg hover:shadow-amber-500/20 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Next Ball</span>
              </button>
            )}

            {auth ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-900/95 px-3 py-1.5 shadow-sm">
                {auth.user.role === 'ADMIN' ? (
                  <Shield className="h-4 w-4 text-amber-400" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                )}
                <div className="leading-tight">
                  <span className="block max-w-[100px] truncate text-[11px] font-semibold text-slate-100">
                    {auth.user.name}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
                    {auth.user.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Sign out"
                  className="ml-1 rounded p-1 text-slate-400 transition hover:text-rose-300 hover:bg-rose-500/10"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="btn-premium inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 shadow-md shadow-emerald-500/10 transition hover:bg-emerald-500/25 hover:shadow-lg hover:shadow-emerald-500/20"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Offline Cached Indicator */}
        {status === 'OFFLINE' && lastCachedAt && (
          <div className="mt-3 animate-pulse-glow rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-[11px] text-rose-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
              Offline mode — showing last cached scorecard from{' '}
              {new Date(lastCachedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        )}

        {/* Main Scoreboard Card */}
        {isLoading && !scoreboard ? (
          <div
            className="mt-3 rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4"
            aria-label="Loading scoreboard"
          >
            <div className="skeleton h-4 w-[55%]" />
            <div className="mt-3 flex items-end justify-between">
              <div className="skeleton h-10 w-32 rounded-lg" />
              <div className="skeleton h-5 w-28 rounded-lg" />
            </div>
            <div className="mt-4 skeleton h-8 w-full rounded-lg" />
          </div>
        ) : (
          <section
            aria-label="Live match scoreboard"
            className="broadcast-card broadcast-card-glow mt-3 rounded-2xl border border-slate-800/95 p-4 shadow-2xl shadow-black/50"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-200">
                  {battingTeam}{' '}
                  <span className="font-normal text-slate-500">vs {bowlingTeam}</span>
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-slate-700/80 bg-slate-800/90 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-300 shadow-sm">
                {activeInnings === 1 ? '1st Innings' : '2nd Innings'}
              </span>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-4">
              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-4xl font-extrabold tracking-tight text-white score-glow transition-all duration-300">
                  {activeStats?.runs ?? 0}
                </span>
                <span className="text-4xl font-extrabold tracking-tight text-rose-400/80">
                  /{activeStats?.wickets ?? 0}
                </span>
                <span className="text-sm font-medium text-slate-400">
                  ({activeStats?.overs ?? '0.0'} / {match?.oversLimit ?? 20} ov)
                </span>
              </div>

              <div className="text-right tabular-nums">
                <div className="flex items-center justify-end gap-2">
                  <span className="text-[11px] uppercase tracking-widest text-slate-500">
                    CRR
                  </span>
                  <span className="text-sm font-bold text-emerald-400 tabular-nums transition-all duration-200">
                    {(activeStats?.runRate ?? 0).toFixed(2)}
                  </span>
                </div>
                {activeInnings === 2 && firstInningsStats && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-300">
                    Target: {firstInningsStats.runs + 1}
                  </p>
                )}
              </div>
            </div>

            {/* Batter & Bowler Strip */}
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 text-[11px]">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-slate-100">
                  <span className="truncate font-semibold">
                    {strikerName}
                    <span className="text-emerald-400 tabular-nums">*</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-300 transition-all duration-200">
                    {strikerStats
                      ? `${strikerStats.runs}(${strikerStats.balls})`
                      : '0(0)'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-400">
                  <span className="truncate">{nonStrikerName}</span>
                  <span className="shrink-0 tabular-nums transition-all duration-200">
                    {nonStrikerStats
                      ? `${nonStrikerStats.runs}(${nonStrikerStats.balls})`
                      : '0(0)'}
                  </span>
                </div>
              </div>

              <div className="min-w-0 border-l border-slate-800/80 pl-3">
                <p className="text-[10px] uppercase tracking-widest text-slate-500">
                  Bowler
                </p>
                <div className="mt-0.5 flex items-center justify-between gap-1 text-slate-200">
                  <span className="truncate font-semibold">{bowlerName}</span>
                  <span className="shrink-0 tabular-nums text-slate-300 transition-all duration-200">
                    {bowlerStats
                      ? `${bowlerStats.wickets}-${bowlerStats.runsConceded} (${formatBowlerOvers(bowlerStats.legalBalls)})`
                      : '0-0 (0.0)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Horizontally Scrolling "This Over" Pill Strip */}
            <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-3">
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Over {currentOverNumber}
              </span>
              <div
                className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
                aria-label="Current over deliveries"
              >
                {thisOverBalls.length === 0 ? (
                  <span className="text-[11px] text-slate-500">
                    Waiting for first delivery...
                  </span>
                ) : (
                  thisOverBalls.map((ball) => {
                    const pill = formatBallPill(ball);
                    return (
                      <span
                        key={ball.seq}
                        aria-label={`Ball ${ball.over}.${ball.ballInOver}: ${pill.label}`}
                        className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] tabular-nums ${pill.className}`}
                      >
                        {pill.label}
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        )}

        {/* Latest Innings Summary Banner */}
        {latestSummary && (
          <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-xs shadow-md shadow-emerald-500/10">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Innings {latestSummary.innings} AI Highlights
            </div>
            <p className="whitespace-pre-line text-[11px] leading-relaxed text-slate-200">
              {latestSummary.summary}
            </p>
          </div>
        )}
      </div>
    </header>
  );
}
