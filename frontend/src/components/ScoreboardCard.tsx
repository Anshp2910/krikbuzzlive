'use client';

import { LogIn, LogOut, Play, Shield, Sparkles, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

export function formatBallPill(ball: Ball): { label: string; className: string } {
  if (ball.isWicket) {
    return {
      label: 'W',
      className:
        'inline-flex items-center justify-center rounded-full bg-rose shadow-[0_0_10px_#f43f5e]/50 ring-1 ring-rose/40 text-[11px] font-black tabular-nums-strict',
    };
  }
  if (ball.extraType === 'WIDE') {
    return {
      label: 'WD',
      className:
        'inline-flex items-center gap-0.5 rounded-full border border-sky/60 bg-sky/10 text-sky-light text-[11px] font-semibold tabular-nums-strict shadow-[0_0_6px_#0ea5e9]/20',
    };
  }
  if (ball.extraType === 'NO_BALL') {
    return {
      label: 'NB',
      className:
        'inline-flex items-center gap-0.5 rounded-full border border-sky/60 bg-sky/10 text-sky-light text-[11px] font-semibold tabular-nums-strict shadow-[0_0_6px_#0ea5e9]/20',
    };
  }
  if (ball.runs === 6) {
    return {
      label: '6',
      className:
        'inline-flex items-center justify-center rounded-full bg-accent text-bg-deep text-[11px] font-black tabular-nums-strict shadow-[0_0_10px_#10b981]/50 ring-1 ring-accent/40 animate-neon-pulse',
    };
  }
  if (ball.runs === 4) {
    return {
      label: '4',
      className:
        'inline-flex items-center justify-center rounded-full border border-sky/60 bg-sky/15 text-sky-light text-[11px] font-semibold tabular-nums-strict shadow-[0_0_6px_#0ea5e9]/20',
    };
  }
  if (ball.runs === 0 && ball.extras === 0) {
    return {
      label: '\u2022',
      className: 'inline-flex items-center justify-center rounded-full bg-line text-text-dim text-[11px] tabular-nums-strict',
    };
  }
  const total = ball.runs + ball.extras;
  if (total >= 1 && total <= 3) {
    return {
      label: String(total),
      className: 'inline-flex items-center justify-center rounded-full border border-line/60 bg-bg-card text-text-primary text-[11px] tabular-nums-strict shadow-[0_0_4px_rgba(0,0,0,0.3)]',
    };
  }
  return {
    label: String(total),
    className: 'inline-flex items-center justify-center rounded-full border border-line/60 bg-bg-card text-text-primary text-[11px] tabular-nums-strict shadow-[0_0_4px_rgba(0,0,0,0.3)]',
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

  const collapsedRef = useRef<boolean>(false);
  const _collapsedRef = collapsedRef;
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [tickerExpanded, setTickerExpanded] = useState(false);
  const prevRunsRef = useRef<number | null>(null);
  const prevWicketsRef = useRef<number | null>(null);
  const [pulseRun, setPulseRun] = useState(false);
  const [pulseWicket, setPulseWicket] = useState(false);

  useEffect(() => {
    const runs = activeStats?.runs ?? 0;
    const wickets = activeStats?.wickets ?? 0;

    if (prevRunsRef.current !== null && runs !== prevRunsRef.current) {
      setPulseRun(true);
      const t = setTimeout(() => setPulseRun(false), 1300);
      return () => clearTimeout(t);
    }
    if (prevWicketsRef.current !== null && wickets > prevWicketsRef.current) {
      setPulseWicket(true);
      const t = setTimeout(() => setPulseWicket(false), 1500);
      return () => clearTimeout(t);
    }
    prevRunsRef.current = runs;
    prevWicketsRef.current = wickets;
  }, [activeStats?.runs, activeStats?.wickets]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    setCollapsed(false);
    if (mobile) {
      const onScroll = () => setCollapsed(window.scrollY > 80);
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      return () => window.removeEventListener('scroll', onScroll);
    }
  }, []);

  const lastThreePills =
    thisOverBalls.length > 0
      ? thisOverBalls.slice(-3).map((b) => formatBallPill(b))
      : [];

  return (
          <header className="broadcast-frame sticky top-0 z-30 border-b border-line/90 bg-bg-deep/95 backdrop-blur-xl sm:shadow-[0_1px_0_rgba(16,185,129,0.25)]">
      <div className="mx-auto max-w-2xl px-4 pb-4 pt-4 sm:px-6">
        {/* Top Broadcast Utility Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 shadow-sm shadow-accent/10">
                <div className="h-3 w-3 rounded-full bg-accent-light opacity-70" />
                <div className="h-1 w-3 rounded-full bg-accent-light/50 translate-y-1" />
              </div>
              <span className="text-lg font-black tracking-tight text-text-primary sm:text-xl">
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
                className="btn-premium inline-flex items-center gap-1.5 rounded-lg border border-amber/50 bg-amber/15 px-3 py-1.5 text-[11px] font-semibold text-amber tabular-nums-strict shadow-md shadow-amber/10 transition hover:bg-amber/25 hover:shadow-lg hover:shadow-amber/20 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Next Ball</span>
              </button>
            )}

            {auth ? (
              <div className="flex items-center gap-2 rounded-lg border border-line/90 bg-bg-surface/95 px-3 py-1.5 shadow-sm">
                {auth.user.role === 'ADMIN' ? (
                  <Shield className="h-4 w-4 text-amber" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-4 w-4 text-accent-light" aria-hidden="true" />
                )}
                <div className="leading-tight">
                  <span className="block max-w-[100px] truncate text-[11px] font-semibold text-text-primary">
                    {auth.user.name}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-text-dim">
                    {auth.user.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Sign out"
                  className="ml-1 rounded p-1 text-text-dim transition hover:text-rose hover:bg-rose/10"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="btn-premium inline-flex items-center gap-1.5 rounded-lg border border-accent/50 bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent-light shadow-md shadow-accent/10 transition hover:bg-accent/25 hover:shadow-lg hover:shadow-accent/20"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Offline Cached Indicator */}
        {status === 'OFFLINE' && lastCachedAt && (
          <div className="mt-3 rounded-lg border border-rose/30 bg-rose/10 px-3 py-1.5 text-[11px] text-rose tabular-nums-strict">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-rose" />
              Offline mode — showing last cached scorecard from{' '}
              {new Date(lastCachedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        )}

        {/* Mobile collapsed compact bar: shown when scrollY > 80 on <640px */}
        {collapsed && isMobile && (
          <div
            className="mx-auto max-w-3xl mt-3 rounded-xl border border-accent/30 bg-bg-elevated px-3 py-2 shadow-md shadow-accent/10">
            <div className="flex items-center gap-2">
              <span
                className={`text-lg font-extrabold tabular-nums-strict text-text-primary ${pulseRun ? 'animate-score-pop' : ''}`}
                aria-label={`${activeStats?.runs ?? 0} runs`}
              >
                {activeStats?.runs ?? 0}
              </span>
              <span className="text-lg font-extrabold tabular-nums-strict text-rose/80">
                /{activeStats?.wickets ?? 0}
              </span>
              <span className="text-xs tabular-nums-strict text-text-dim">
                ({activeStats?.overs ?? '0.0'} ov)
              </span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-text-dim tracking-wider">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums-strict text-accent-light">
                <span className="h-2 w-2 rounded-full bg-accent-light opacity-80 animate-neon-pulse shadow-[0_0_8px_#34d399]/50" />
                LIVE
              </span>
              <span className="ml-auto flex items-center gap-1.5">
                {lastThreePills.map((pill) => (
                  <span
                    key={pill.label}
                    className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded-full border px-1 text-[10px] tabular-nums-strict shadow-sm ${pill.className}`}
                    aria-label={pill.label}
                  >
                    {pill.label}
                  </span>
                ))}
              </span>
            </div>
          </div>
        )}

        {/* Main Scoreboard Card */}
        {!isLoading && !match && !scoreboard ? (
          <div
            className="mt-3 rounded-2xl border border-dashed border-line/60 bg-bg-deep/40 p-6 text-center"
            aria-label="No match data available"
          >
            <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-accent/15 text-accent-light shadow-md">
              <Shield className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-bold text-text-primary mb-1">
              No match data available
            </h3>
            <p className="text-sm text-text-dim/80 max-w-xs mx-auto">
              A live match is not currently available. Check back later or refresh the page.
            </p>
          </div>
        ) : isLoading && !scoreboard ? (
          <div
            className="mt-3 rounded-2xl border border-line/60 bg-bg-deep/30 p-4"
            aria-label="Loading scoreboard"
          >
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <div className="skeleton-shimmer h-4 w-32 rounded" />
                <div className="skeleton-shimmer h-5 w-16 rounded-full" />
              </div>
              <div className="flex items-end justify-between">
                <div className="skeleton-shimmer h-12 w-48 rounded" />
                <div className="skeleton-shimmer h-5 w-20 rounded" />
              </div>
              <div className="skeleton-shimmer h-6 w-full max-w-md rounded" />
            </div>
          </div>
        ) : (
          <div
            className={`overflow-hidden transition-all duration-300 ${collapsed && isMobile ? 'max-h-[60px]' : ''}`}
            aria-hidden={collapsed && isMobile ? 'true' : 'false'}
          >
          <section
            aria-label="Live match scoreboard"
            className="broadcast-card mt-3 p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text-primary">
                  {battingTeam}{' '}
                  <span className="font-normal text-text-dim">vs {bowlingTeam}</span>
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-line/80 bg-bg-elevated/90 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-text-dim shadow-sm">
                {activeInnings === 1 ? '1st Innings' : '2nd Innings'}
              </span>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-4">
              <div className="flex items-baseline gap-3 tabular-nums-strict">
                <span className={`text-[clamp(2rem,8vw,4.25rem)] font-extrabold tracking-tight text-text-primary ${pulseRun ? 'animate-score-pop' : ''}`}>
                  {activeStats?.runs ?? 0}
                </span>
                <span className={`text-[clamp(2rem,8vw,4.25rem)] font-extrabold tracking-tight text-rose/80 ${pulseWicket ? 'animate-wicket-flash' : ''}`} aria-live="polite">
                  /{activeStats?.wickets ?? 0}
                </span>
                <span className="text-sm font-medium text-text-dim">
                  ({activeStats?.overs ?? '0.0'} / {match?.oversLimit ?? 20} ov)
                </span>
              </div>

              <div className="text-right tabular-nums-strict">
                <div className="flex items-center justify-end gap-2">
                  <span className="text-[11px] uppercase tracking-widest text-text-dim">
                    CRR
                  </span>
                  <span className="text-lg font-bold text-accent-light tabular-nums-strict transition-all duration-200">
                    {(activeStats?.runRate ?? 0).toFixed(2)}
                  </span>
                </div>
                {activeInnings === 2 && firstInningsStats && (
                  <p className="mt-1 text-sm font-semibold text-amber">
                    Target: {firstInningsStats.runs + 1}
                  </p>
                )}
              </div>
            </div>

            {/* Batter & Bowler Strip */}
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line/80 pt-3 text-[11px]">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-text-primary">
                  <span className="truncate font-semibold">
                    {strikerName}
                    <span className="text-accent-light tabular-nums-strict">*</span>
                  </span>
                  <span className="shrink-0 tabular-nums-strict text-text-dim transition-all duration-200">
                    {strikerStats
                      ? `${strikerStats.runs}(${strikerStats.balls})`
                      : '0(0)'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-text-dim">
                  <span className="truncate">{nonStrikerName}</span>
                  <span className="shrink-0 tabular-nums-strict transition-all duration-200">
                    {nonStrikerStats
                      ? `${nonStrikerStats.runs}(${nonStrikerStats.balls})`
                      : '0(0)'}
                  </span>
                </div>
              </div>

              <div className="min-w-0 border-l border-line/80 pl-3">
                <p className="text-[10px] uppercase tracking-widest text-text-dim">
                  Bowler
                </p>
                <div className="mt-0.5 flex items-center justify-between gap-1 text-text-primary">
                  <span className="truncate font-semibold">{bowlerName}</span>
                  <span className="shrink-0 tabular-nums-strict text-text-dim transition-all duration-200">
                    {bowlerStats
                      ? `${bowlerStats.wickets}-${bowlerStats.runsConceded} (${formatBowlerOvers(bowlerStats.legalBalls)})`
                      : '0-0 (0.0)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Horizontally Scrolling "This Over" Pill Strip */}
            <div className="mt-3 flex items-center gap-2 border-t border-line/80 pt-3">
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-text-dim">
                Over {currentOverNumber}
              </span>
              <div
                className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
                aria-label="Current over deliveries"
              >
                {thisOverBalls.length === 0 ? (
                  <span className="text-[11px] text-text-dim">
                    Waiting for first delivery...
                  </span>
                ) : (
                  thisOverBalls.map((ball) => {
                    const pill = formatBallPill(ball);
                    return (
                      <span
                        key={ball.seq}
                        aria-label={`Ball ${ball.over}.${ball.ballInOver}: ${pill.label}`}
                        className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] tabular-nums-strict ${pill.className}`}
                      >
                        {pill.label}
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        </div>
        )}

        {/* AI Highlights slim collapsible ticker, directly beneath the scoreboard */}
        {latestSummary && (
          <div
            className="mx-auto max-w-3xl mt-2 rounded-xl border border-accent/40 bg-accent/8 px-3 transition-all duration-200 shadow-[0_0_16px_#10b981]/20"
            style={{ maxHeight: tickerExpanded ? '200px' : 'auto', minHeight: tickerExpanded ? 'auto' : '44px' }}
          >
            <button
              type="button"
              onClick={() => setTickerExpanded((v) => !v)}
              className="w-full flex items-center gap-2 text-left text-xs font-semibold text-text-primary hover:bg-accent/10 rounded-md px-2 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              aria-expanded={tickerExpanded}
              aria-label="AI Highlights — expand or collapse"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent-light shrink-0" aria-hidden="true" />
              <span className="truncate">
                Innings {latestSummary.innings} AI Highlights · {latestSummary.summary}
              </span>
              <span className="ml-auto shrink-0 text-[10px] font-bold uppercase tracking-widest text-text-dim">
                {tickerExpanded ? 'Collapse' : 'Expand'}
              </span>
            </button>
            {tickerExpanded && (
              <p className="mt-1.5 px-2 pb-2 text-[11px] leading-relaxed text-text-primary">
                {latestSummary.summary}
              </p>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
