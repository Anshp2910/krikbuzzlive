import {
  AuthState,
  Ball,
  ChatMessage,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucketLabel,
  Scoreboard,
} from '@/types/match';

const DEFAULT_BACKEND_URL = 'https://krikbuzzlive.onrender.com'; // redeploy trigger 2026-12-23 v2

// Primary backend URL (from env or default)
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.BACKEND_URL ||
  DEFAULT_BACKEND_URL;

// Fallback backend URL - can be set for offline/degraded mode
// When both PRIMARY and FALLBACK are unreachable, the API layer will
// throw ApiError with status 0 (network error) which callers can catch
export const FALLBACK_BACKEND_URL =
  process.env.NEXT_PUBLIC_FALLBACK_API_URL ||
  'http://localhost:3000'; // local development fallback

export const PRIMARY_WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
    (new URL(DEFAULT_BACKEND_URL).protocol.replace('http', 'ws') + '//' +
    DEFAULT_BACKEND_URL.replace(/^https?:\/\//, '')).replace(/\/+$/, '');

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
    (new URL(FALLBACK_BACKEND_URL).protocol.replace('http', 'ws') + '//' +
    FALLBACK_BACKEND_URL.replace(/^https?:\/\//, '')).replace(/\/+$/, '') ||
    PRIMARY_WS_URL;


export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly reason?: string,
    public readonly responsePayload?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ApiError);
    }
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }

  // Try primary API URL first, then fallback
  const urlsToTry = [API_URL, FALLBACK_BACKEND_URL].filter(
    (url) => url !== API_URL || true, // always try both
  );

  let lastError: Error | null = null;

  for (const baseUrl of urlsToTry) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        reason?: string;
        answer?: string;
      };

      if (!response.ok) {
        let detail: string | undefined;
        let reason: string | undefined;
        let responsePayload: Record<string, unknown> | undefined;
        try {
          const body = await response.json() as { error?: string; reason?: string };
          detail = body.error ?? undefined;
          reason = body.reason;
          responsePayload = body as Record<string, unknown>;
        } catch (firstParse) {
          const text = (await response.text().catch(() => ''));
          detail = text.trim() || `Request failed (${response.status})`;
        }
        throw new ApiError(
          response.status,
          detail ?? `Request failed (${response.status})`,
          reason,
          responsePayload,
        );
      }
      return (await response.json()) as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // Try next URL, continue loop
    }
  }

  // All URLs failed - throw the last error
  throw lastError;
}

export async function fetchMatches(): Promise<MatchSummary[]> {
  const data = await requestJson<{ matches: MatchSummary[] }>('/api/matches');
  return data.matches;
}

export async function fetchBalls(matchId: string, since = 0): Promise<Ball[]> {
  const data = await requestJson<{ balls: Ball[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
  );
  return data.balls;
}

export async function fetchLeaderboard(
  matchId: string,
): Promise<LeaderboardEntry[]> {
  const data = await requestJson<{ leaderboard: LeaderboardEntry[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
  );
  return data.leaderboard;
}

export async function fetchChatHistory(matchId: string): Promise<ChatMessage[]> {
  const data = await requestJson<{ messages: ChatMessage[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
  );
  return data.messages;
}

export async function signup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthState> {
  return requestJson<AuthState>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthState> {
  return requestJson<AuthState>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function submitPrediction(
  matchId: string,
  token: string,
  input: { innings: number; over: number; bucket: PredictionBucketLabel },
): Promise<{
  prediction: {
    id: string;
    innings: number;
    over: number;
    bucket: PredictionBucketLabel;
  };
}> {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, token);
}

export async function sendChatMessage(
  matchId: string,
  token: string,
  text: string,
): Promise<{ message: ChatMessage }> {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  }, token);
}

export async function askMatch(
  matchId: string,
  question: string,
): Promise<{ answer: string }> {
  return requestJson(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function simulateBall(
  matchId: string,
  token: string,
): Promise<{ ball: Ball; scoreboard: Scoreboard }> {
  return requestJson(
    `/api/matches/${encodeURIComponent(matchId)}/simulate`,
    { method: 'POST', body: JSON.stringify({}) },
    token,
  );
}
