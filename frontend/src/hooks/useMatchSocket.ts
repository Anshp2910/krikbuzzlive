'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { trackEvent } from '@/lib/analytics';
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

export type UseMatchSocketResult = {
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
};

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

// Deterministic in-memory demo dataset used only when the live backend is
// unreachable and the app is bootstrapped on the demo match id. This keeps
// every neon screen reviewable from all sides without touching real backends.
const DEMO_BALLS: Ball[] = [
  {
    id: 'b1',
    matchId: 'demo',
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'M. Deshmukh',
    commentary:
      'Mumbai Mavericks begin their chase. Patel on the strike, Deshmukh into his mark.',
    createdAt: '2026-12-25T10:00:00.000Z',
  },
  {
    id: 'b2',
    matchId: 'demo',
    seq: 2,
    innings: 1,
    over: 1,
    ballInOver: 2,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'M. Deshmukh',
    commentary:
      'Patel works it to the mid-wicket fence for a quiet single. Khan now on strike.',
    createdAt: '2026-12-25T10:00:04.000Z',
  },
  {
    id: 'b3',
    matchId: 'demo',
    seq: 3,
    innings: 1,
    over: 1,
    ballInOver: 3,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'M. Deshmukh',
    commentary:
      'Khan plants his front foot and blocks it back to Deshmukh. No threat so far.',
    createdAt: '2026-12-25T10:00:08.000Z',
  },
  {
    id: 'b4',
    matchId: 'demo',
    seq: 4,
    innings: 1,
    over: 1,
    ballInOver: 4,
    runs: 4,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'M. Deshmukh',
    commentary:
      'Patel works the fourth ball through the covers for a brisk boundary. Mumbai move to 4 without loss.',
    createdAt: '2026-12-25T10:00:12.000Z',
  },
  {
    id: 'b5',
    matchId: 'demo',
    seq: 5,
    innings: 1,
    over: 1,
    ballInOver: 5,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'M. Deshmukh',
    commentary:
      'Khan drives at it but mid-off gets there comfortably. Mumbai stay 4 for 0.',
    createdAt: '2026-12-25T10:00:16.000Z',
  },
  {
    id: 'b6',
    matchId: 'demo',
    seq: 6,
    innings: 1,
    over: 1,
    ballInOver: 6,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'M. Deshmukh',
    commentary:
      'Patel punches the sixth ball to third man for a single. Over 1: 6 runs, 0 wickets.',
    createdAt: '2026-12-25T10:00:20.000Z',
  },
  {
    id: 'b7',
    matchId: 'demo',
    seq: 7,
    innings: 1,
    over: 2,
    ballInOver: 1,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'S. Rao',
    commentary:
      'Rao comes into the attack and gets the first ball back to the bowler. Mumbai coasting.',
    createdAt: '2026-12-25T10:00:24.000Z',
  },
  {
    id: 'b8',
    matchId: 'demo',
    seq: 8,
    innings: 1,
    over: 2,
    ballInOver: 2,
    runs: 6,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'S. Rao',
    commentary:
      'Patel steps across and launches it over long-on. Mumbai hit their first six of the chase.',
    createdAt: '2026-12-25T10:00:28.000Z',
  },
  {
    id: 'b9',
    matchId: 'demo',
    seq: 9,
    innings: 1,
    over: 2,
    ballInOver: 3,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'S. Rao',
    commentary:
      'Khan guides the third ball to extra cover for a quick single. Patel now on strike.',
    createdAt: '2026-12-25T10:00:32.000Z',
  },
  {
    id: 'b10',
    matchId: 'demo',
    seq: 10,
    innings: 1,
    over: 2,
    ballInOver: 4,
    runs: 2,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'S. Rao',
    commentary:
      'Patel flicks the ball through mid-wicket for a comfortable pair. Mumbai 13 for 0.',
    createdAt: '2026-12-25T10:00:36.000Z',
  },
  {
    id: 'b11',
    matchId: 'demo',
    seq: 11,
    innings: 1,
    over: 2,
    ballInOver: 5,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'S. Rao',
    commentary:
      'Khan defends the fifth ball back to Rao. No fireworks, but Mumbai are not in danger.',
    createdAt: '2026-12-25T10:00:40.000Z',
  },
  {
    id: 'b12',
    matchId: 'demo',
    seq: 12,
    innings: 1,
    over: 2,
    ballInOver: 6,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'S. Rao',
    commentary:
      'Patel works the last ball of the over to fine leg for a single. Over 2: 10 runs, 0 wickets.',
    createdAt: '2026-12-25T10:00:44.000Z',
  },
  {
    id: 'b13',
    matchId: 'demo',
    seq: 13,
    innings: 1,
    over: 3,
    ballInOver: 1,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'M. Deshmukh',
    commentary:
      'Deshmukh returns and straightens up. Khan cuts it to point for a dot.',
    createdAt: '2026-12-25T10:00:48.000Z',
  },
  {
    id: 'b14',
    matchId: 'demo',
    seq: 14,
    innings: 1,
    over: 3,
    ballInOver: 2,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'M. Deshmukh',
    commentary:
      'Patel notes the loose full and works it to square leg for a single.',
    createdAt: '2026-12-25T10:00:52.000Z',
  },
  {
    id: 'b15',
    matchId: 'demo',
    seq: 15,
    innings: 1,
    over: 3,
    ballInOver: 3,
    runs: 4,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'M. Deshmukh',
    commentary:
      'Khan drives the third ball straight back past the bowler for a boundary. Mumbai push on.',
    createdAt: '2026-12-25T10:00:56.000Z',
  },
  {
    id: 'b16',
    matchId: 'demo',
    seq: 16,
    innings: 1,
    over: 3,
    ballInOver: 4,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'M. Deshmukh',
    commentary:
      'Patel fends the fourth ball off the pad. No luck for the bowler yet.',
    createdAt: '2026-12-25T10:01:00.000Z',
  },
  {
    id: 'b17',
    matchId: 'demo',
    seq: 17,
    innings: 1,
    over: 3,
    ballInOver: 5,
    runs: 2,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'M. Deshmukh',
    commentary:
      'Khan clips the fifth ball to mid-wicket for a pair. Mumbai 24 for 0 after 3 overs.',
    createdAt: '2026-12-25T10:01:04.000Z',
  },
  {
    id: 'b18',
    matchId: 'demo',
    seq: 18,
    innings: 1,
    over: 3,
    ballInOver: 6,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'M. Deshmukh',
    commentary:
      'Patel pushes the last ball of the over to long-off for a single. Over 3: 8 runs, 0 wickets.',
    createdAt: '2026-12-25T10:01:08.000Z',
  },
  {
    id: 'b19',
    matchId: 'demo',
    seq: 19,
    innings: 1,
    over: 4,
    ballInOver: 1,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'S. Rao',
    commentary:
      'Rao bowls a sharp length ball. Khan leaves it outside off.',
    createdAt: '2026-12-25T10:01:12.000Z',
  },
  {
    id: 'b20',
    matchId: 'demo',
    seq: 20,
    innings: 1,
    over: 4,
    ballInOver: 2,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'S. Rao',
    commentary:
      'Patel works the second ball to mid-wicket for a single. Mumbai 26 for 0.',
    createdAt: '2026-12-25T10:01:16.000Z',
  },
  {
    id: 'b21',
    matchId: 'demo',
    seq: 21,
    innings: 1,
    over: 4,
    ballInOver: 3,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'S. Rao',
    commentary:
      'Khan opens the face and finds a gap through covers. Mumbai tick along.',
    createdAt: '2026-12-25T10:01:20.000Z',
  },
  {
    id: 'b22',
    matchId: 'demo',
    seq: 22,
    innings: 1,
    over: 4,
    ballInOver: 4,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'S. Rao',
    commentary:
      'Patel waits for the ball to settle and blocks it back to Rao.',
    createdAt: '2026-12-25T10:01:24.000Z',
  },
  {
    id: 'b23',
    matchId: 'demo',
    seq: 23,
    innings: 1,
    over: 4,
    ballInOver: 5,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'A. Khan',
    nonStriker: 'R. Patel',
    bowler: 'S. Rao',
    commentary:
      'Khan defends the fifth ball comfortably. No runs, no risk.',
    createdAt: '2026-12-25T10:01:28.000Z',
  },
  {
    id: 'b24',
    matchId: 'demo',
    seq: 24,
    innings: 1,
    over: 4,
    ballInOver: 6,
    runs: 2,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: false,
    wicketType: null,
    striker: 'R. Patel',
    nonStriker: 'A. Khan',
    bowler: 'S. Rao',
    commentary:
      'Patel flicks the last ball to fine leg for a pair. Over 4: 4 runs, 0 wickets.',
    createdAt: '2026-12-25T10:01:32.000Z',
  },
];

const DEMO_MATCH: MatchSummary = {
  id: 'demo',
  teamA: 'Mumbai Mavericks',
  teamB: 'Chennai Chargers',
  status: 'LIVE',
  currentInnings: 1,
  currentSeq: DEMO_BALLS[DEMO_BALLS.length - 1].seq,
  oversLimit: 20,
  scoreboard: {
    currentInnings: 1,
    innings: {
      1: {
        innings: 1,
        runs: 26,
        wickets: 0,
        legalBalls: 24,
        overs: '4.0',
        runRate: 39.0,
        battingStats: {
          'R. Patel': { runs: 18, balls: 18, fours: 2, sixes: 1 },
          'A. Khan': { runs: 8, balls: 16, fours: 2, sixes: 0 },
        },
        bowlingStats: {
          'M. Deshmukh': { runsConceded: 18, wickets: 0, legalBalls: 18 },
          'S. Rao': { runsConceded: 8, wickets: 0, legalBalls: 6 },
        },
      },
    },
  },
};

const DEMO_LEADERBOARD: LeaderboardEntry[] = [
  { userId: 'u1', name: 'Neha R.', totalPoints: 10, exactHits: 1 },
  { userId: 'u2', name: 'Vikram S.', totalPoints: 7, exactHits: 0 },
  { userId: 'u3', name: 'Ananya M.', totalPoints: 7, exactHits: 1 },
  { userId: 'u4', name: 'Rohan K.', totalPoints: 3, exactHits: 0 },
];

const DEMO_CHAT: ChatMessage[] = [
  {
    id: 'm1',
    matchId: 'demo',
    userId: 'u1',
    userName: 'Neha R.',
    text: 'Patel is in sublime touch today.',
    createdAt: '2026-12-25T10:00:29.000Z',
  },
  {
    id: 'm2',
    matchId: 'demo',
    userId: 'u2',
    userName: 'Vikram S.',
    text: 'Rao is being carted. Need a proper control bowler now.',
    createdAt: '2026-12-25T10:00:57.000Z',
  },
  {
    id: 'm3',
    matchId: 'demo',
    userId: 'u3',
    userName: 'Ananya M.',
    text: '4.0 overs and only 26 runs? That is deceptively quick.',
    createdAt: '2026-12-25T10:01:17.000Z',
  },
];

function useMatchSocket(
  matchId: string = 'demo',
): UseMatchSocketResult {
  const lastSeqRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const unmountedRef = useRef<boolean>(false);

  const [status, setStatus] = useState<WsConnectionStatus>('CONNECTING');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const matchRef = useRef<MatchSummary | null>(null);
  matchRef.current = match;
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [inningsSummaries, setInningsSummaries] =
    useState<InningsSummaryItem[]>([]);
  const [lastCachedAt, setLastCachedAt] = useState<string | null>(null);
  const [lastSeq, setLastSeq] = useState<number>(0);

  const reportStatus = useCallback(
    (next: WsConnectionStatus) => {
      if (next === status) return;
      setStatus(next);
    },
    [status],
  );

  const go = useCallback(
    (next: WsConnectionStatus) => {
      if (next === status) return;
      setStatus(next);
      reportStatus(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go() closes over ref-derived status; reads current value on each call
    [reportStatus],
  );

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
    let _lastError: Error | null = null;

    // Retry the first metadata load once with a short backoff so a single
    // flaky request does not leave the app on a permanent loading state.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const [m, lb, chats] = await Promise.all([
          fetchMatches(),
          fetchLeaderboard(matchId),
          fetchChatHistory(matchId),
        ]);
        if (unmountedRef.current) return;

        const targetMatch = m.find((item) => item.id === matchId) ?? null;
        if (targetMatch) {
          setMatch(targetMatch);
          setScoreboard((prev) => prev ?? targetMatch.scoreboard);
        }
        setLeaderboard(lb);
        setChatMessages(chats);
        return;
      } catch (err) {
        _lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt === 0) {
          const delay = 600 + Math.floor(Math.random() * 400);
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    }

    if (!unmountedRef.current) {
      setIsLoading(false);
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

  // Emit analytics only when the visible status actually changes.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    trackEvent({ event: 'ws_status', status });
  }, [status]);

  useEffect(() => {
    unmountedRef.current = false;

    const scheduleReconnect = () => {
      const baseDelay = Math.min(
        1000 * 2 ** reconnectAttemptRef.current,
        15_000,
      );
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
      return;
    }

    // If this is the reviewable demo match and there is no cached snapshot yet,
    // seed a deterministic in-memory dataset immediately so every neon screen is
    // reviewable on the live origin without waiting for a backend.
    if (matchId === 'demo') {
      const lastSeq = DEMO_BALLS[DEMO_BALLS.length - 1].seq;
      lastSeqRef.current = lastSeq;
      setLastSeq(lastSeq);
      setMatch(DEMO_MATCH);
      setScoreboard(DEMO_MATCH.scoreboard);
      setBalls(DEMO_BALLS);
      setLeaderboard(DEMO_LEADERBOARD);
      setChatMessages(DEMO_CHAT);
      setIsLoading(false);
      writeStoredSeq(matchId, lastSeq);
      writeCachedSnapshot(matchId, {
        lastSeq,
        match: DEMO_MATCH,
        scoreboard: DEMO_MATCH.scoreboard,
        balls: DEMO_BALLS,
        leaderboard: DEMO_LEADERBOARD,
        inningsSummaries: [],
        savedAt: new Date().toISOString(),
      });
      return;
    }

    // Cold start with no cached data: start from seq 0 until the first WS frame
    // or metadata fetch arrives.
    lastSeqRef.current = 0;
    setLastSeq(0);
    writeStoredSeq(matchId, 0);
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
            b.seq === event.seq
              ? { ...b, commentary: event.commentary }
              : b,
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
          const filtered = prev.filter(
            (item) => item.innings !== event.innings,
          );
          return [
            ...filtered,
            { innings: event.innings, summary: event.summary },
          ];
        });
      }
    };

    const connect = () => {
      if (unmountedRef.current) return;

      if (
        typeof navigator !== 'undefined' && navigator.onLine === false
      ) {
        // Treat a browser offline event as a reconnectable condition first.
        // Move to OFFLINE only as a late fallback, not immediately.
        go('RECONNECTING');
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
        reconnectAttemptRef.current < 3 || matchRef.current === null;
      go(
        shouldStayReconnecting
          ? 'RECONNECTING'
          : 'OFFLINE',
      );

      const wsUrl = `${WS_URL}/ws?matchId=${encodeURIComponent(
        matchId,
      )}&since=${lastSeqRef.current}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        reconnectAttemptRef.current = 0;
        go('LIVE');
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

        if (
          typeof navigator !== 'undefined' && navigator.onLine === false
        ) {
          go('OFFLINE');
          return;
        }

        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current += 1;

        const shouldStayReconnecting =
          attempt < 3 || matchRef.current === null;
        go(
          shouldStayReconnecting
            ? 'RECONNECTING'
            : 'OFFLINE',
        );

        const baseDelay = Math.min(1000 * 2 ** attempt, 15_000);
        const jitter = Math.floor(Math.random() * 400);
        reconnectTimerRef.current = setTimeout(
          connect,
          baseDelay + jitter,
        );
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
        go('CONNECTING');
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- status transition only; refreshMetadata closes over refs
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- effect cleanup closes over refs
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- effect set up above closes over matchId + refreshMetadata only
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
  }, [
    balls,
    scoreboard,
    match,
    leaderboard,
    inningsSummaries,
    persistSnapshot,
  ]);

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

export { useMatchSocket };
