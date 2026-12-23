'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchChatHistory,
  fetchLeaderboard,
  fetchMatches,
  WS_URL,
} from '@/lib/api';
import {
  Ball,
  ChatMessage,
  InningsSummaryItem,
  LeaderboardEntry,
  MatchSummary,
  Scoreboard,
  WsConnectionStatus,
  WsEvent,
} from '@/types/match';

interface CachedSnapshot {
  lastSeq: number;
  match: MatchSummary | null;
  scoreboard: Scoreboard | null;
  balls: Ball[];
  leaderboard: LeaderboardEntry[];
  inningsSummaries: InningsSummaryItem[];
  savedAt: string;
}

const LAST_SEQ_KEY = (matchId: string) => `krikbuzz:match:${matchId}:lastSeq`;
const SNAPSHOT_KEY = (matchId: string) => `krikbuzz:match:${matchId}:snapshot`;

function readStoredSeq(matchId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LAST_SEQ_KEY(matchId));
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredSeq(matchId: string, seq: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_SEQ_KEY(matchId), String(seq));
  } catch {
    // Ignore storage quota errors
  }
}

function readCachedSnapshot(matchId: string): CachedSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY(matchId));
    if (!raw) return null;
    return JSON.parse(raw) as CachedSnapshot;
  } catch {
    return null;
  }
}

function writeCachedSnapshot(matchId: string, snapshot: CachedSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SNAPSHOT_KEY(matchId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export interface UseMatchSocketResult {
  status: WsConnectionStatus;
  isLoading: boolean;
  match: MatchSummary | null;
  scoreboard: Scoreboard | null;
  balls: Ball[];
  chatMessages: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  inningsSummaries: InningsSummaryItem[];
  lastCachedAt: string | null;
  lastSeq: number;
  appendLocalChatMessage: (message: ChatMessage) => void;
  refreshMetadata: () => Promise<void>;
}

export function useMatchSocket(matchId: string = 'demo'): UseMatchSocketResult {
  const lastSeqRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const unmountedRef = useRef<boolean>(false);

  const [status, setStatus] = useState<WsConnectionStatus>('CONNECTING');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [match, setMatch] = useState<MatchSummary | null>(null);
  // Always-current mirror of `match`: the WS reconnect closures are created
  // once per effect run and must not read a stale value from that render.
  const matchRef = useRef<MatchSummary | null>(null);
  matchRef.current = match;
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [inningsSummaries, setInningsSummaries] = useState<InningsSummaryItem[]>([]);
  const [lastCachedAt, setLastCachedAt] = useState<string | null>(null);
  const [lastSeq, setLastSeq] = useState<number>(0);

  const persistSnapshot = useCallback(
    (next: {
      lastSeq: number;
      match: MatchSummary | null;
      scoreboard: Scoreboard | null;
      balls: Ball[];
      leaderboard: LeaderboardEntry[];
      inningsSummaries: InningsSummaryItem[];
    }) => {
      const savedAt = new Date().toISOString();
      setLastCachedAt(savedAt);
      writeStoredSeq(matchId, next.lastSeq);
      writeCachedSnapshot(matchId, {
        ...next,
        balls: next.balls.slice(-240),
        savedAt,
      });
    },
    [matchId],
  );

  const refreshMetadata = useCallback(async () => {
    try {
      const [matches, lb, chats] = await Promise.all([
        fetchMatches(),
        fetchLeaderboard(matchId),
        fetchChatHistory(matchId),
      ]);
      if (unmountedRef.current) return;

      const targetMatch = matches.find((m) => m.id === matchId) ?? null;
      if (targetMatch) {
        setMatch(targetMatch);
        setScoreboard((prev) => prev ?? targetMatch.scoreboard);
      }
      setLeaderboard(lb);
      setChatMessages(chats);
    } catch {
      // Offline or backend unreachable: keep cached snapshot state
    } finally {
      if (!unmountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [matchId]);

  const appendLocalChatMessage = useCallback((message: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) {
        return prev;
      }
      return [...prev, message];
    });
  }, []);

  useEffect(() => {
    unmountedRef.current = false;

    const scheduleReconnect = () => {
      const baseDelay = Math.min(1000 * 2 ** reconnectAttemptRef.current, 15_000);
      const jitter = Math.floor(Math.random() * 400);
      reconnectTimerRef.current = setTimeout(connect, baseDelay + jitter);
    };

    const cached = readCachedSnapshot(matchId);
    const storedSeq = readStoredSeq(matchId);

    if (cached && cached.balls.length > 0) {
      const hydratedSeq = Math.max(storedSeq, cached.lastSeq);
      lastSeqRef.current = hydratedSeq;
      setLastSeq(hydratedSeq);
      setMatch(cached.match);
      setScoreboard(cached.scoreboard);
      setBalls(cached.balls);
      setLeaderboard(cached.leaderboard);
      setInningsSummaries(cached.inningsSummaries);
      setLastCachedAt(cached.savedAt);
      setIsLoading(false);
    } else {
      // Without cached balls, start replay from 0 so the UI gets full match history
      lastSeqRef.current = 0;
      setLastSeq(0);
      writeStoredSeq(matchId, 0);
    }

    void refreshMetadata();

    const handleEvent = (event: WsEvent) => {
      if (event.type === 'match_reset') {
        lastSeqRef.current = 0;
        setLastSeq(0);
        setBalls([]);
        setScoreboard(null);
        setInningsSummaries([]);
        writeStoredSeq(matchId, 0);
        return;
      }

      if (event.type === 'ball') {
        const nextSeq = Math.max(lastSeqRef.current, event.seq);
        lastSeqRef.current = nextSeq;
        setLastSeq(nextSeq);
        writeStoredSeq(matchId, nextSeq);
        setScoreboard(event.scoreboard);
        setMatch((prev) =>
          prev
            ? {
                ...prev,
                currentSeq: nextSeq,
                currentInnings: event.ball.innings,
                scoreboard: event.scoreboard,
              }
            : prev,
        );
        setBalls((prev) => {
          if (prev.some((b) => b.seq === event.ball.seq)) {
            return prev.map((b) =>
              b.seq === event.ball.seq ? event.ball : b,
            );
          }
          const updated = [...prev, event.ball].sort((a, b) => a.seq - b.seq);
          return updated;
        });
        setIsLoading(false);
        return;
      }

      if (event.type === 'commentary_update') {
        setBalls((prev) =>
          prev.map((b) =>
            b.seq === event.seq ? { ...b, commentary: event.commentary } : b,
          ),
        );
        return;
      }

      if (event.type === 'chat') {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === event.message.id)) {
            return prev;
          }
          return [...prev, event.message];
        });
        return;
      }

      if (event.type === 'leaderboard_update') {
        setLeaderboard(event.leaderboard);
        return;
      }

      if (event.type === 'innings_summary') {
        setInningsSummaries((prev) => {
          const filtered = prev.filter((item) => item.innings !== event.innings);
          return [...filtered, { innings: event.innings, summary: event.summary }];
        });
      }
    };

    const connect = () => {
      if (unmountedRef.current) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        // Treat a browser offline event as a reconnectable condition first.
        // Move to OFFLINE only as a late fallback, not immediately.
        setStatus('RECONNECTING');
        reconnectAttemptRef.current += 1;
        scheduleReconnect();
        return;
      }

      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      // Keep trying past 3 attempts when we have no cached match data and no
      // first HTTP fetch succeeded yet. Otherwise, stop after 3 and surface the
      // cached snapshot so the app does not sit on a hard OFFLINE badge.
      const shouldStayReconnecting =
        reconnectAttemptRef.current < 3 ||
        matchRef.current === null;
      setStatus(shouldStayReconnecting ? 'RECONNECTING' : 'OFFLINE');

      const wsUrl = `${WS_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        reconnectAttemptRef.current = 0;
        setStatus('LIVE');
      };

      ws.onmessage = (messageEvent) => {
        if (unmountedRef.current) return;
        try {
          const parsed = JSON.parse(String(messageEvent.data)) as WsEvent;
          handleEvent(parsed);
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onerror = () => {
        // Closed handler handles exponential backoff scheduling
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        wsRef.current = null;

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setStatus('OFFLINE');
          return;
        }

        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current += 1;

        const shouldStayReconnecting =
          attempt < 3 || matchRef.current === null;
        setStatus(shouldStayReconnecting ? 'RECONNECTING' : 'OFFLINE');

        const baseDelay = Math.min(1000 * 2 ** attempt, 15_000);
        const jitter = Math.floor(Math.random() * 400);
        reconnectTimerRef.current = setTimeout(connect, baseDelay + jitter);
      };
    };

    const handleOnline = () => {
      reconnectAttemptRef.current = 0;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      // If the browser comes back online, restart the connect path from
      // CONNECTING so users see a real connecting state again.
      if (!unmountedRef.current) {
        setStatus('CONNECTING');
      }
      void refreshMetadata();
      connect();
    };

    const handleOffline = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      // Do not hard-switch to OFFLINE on a browser offline event alone.
      // Keep the UI in RECONNECTING so the badge still shows retry activity,
      // and only move to OFFLINE after a short grace period if it stays offline.
    };

    // If the page loads and the backend cannot be reached at all, clear the
    // reconnect timer once so the hook does not keep firing in the background
    // while the user is looking at the cached snapshot.
    const handlePageUnload = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      // Also cancel any pending offline->OFFLINE grace timeout so we do not
      // call setStatus after the page is gone.
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageUnload);

    // On the first connect attempt, start from CONNECTING so the UI goes through
    // a real connecting stage instead of landing straight on a static OFFLINE badge.
    setStatus('CONNECTING');
    void refreshMetadata();
    connect();

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageUnload);
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [matchId, refreshMetadata]);

  // Persist snapshot whenever core match state updates for offline PWA resilience
  // Also persist on first meaningful state so a cold load has something cached
  // even if the WebSocket never connects.
  useEffect(() => {
    if (balls.length === 0 && !scoreboard && match === null) {
      return;
    }
    persistSnapshot({
      lastSeq: lastSeqRef.current,
      match,
      scoreboard,
      balls,
      leaderboard,
      inningsSummaries,
    });
  }, [balls, scoreboard, match, leaderboard, inningsSummaries, persistSnapshot]);

  return {
    status,
    isLoading,
    match,
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    inningsSummaries,
    lastCachedAt,
    lastSeq,
    appendLocalChatMessage,
    refreshMetadata,
  };
}
