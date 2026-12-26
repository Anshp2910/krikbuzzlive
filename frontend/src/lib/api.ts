import {
  AuthState,
  Ball,
  ChatMessage,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucketLabel,
  Scoreboard,
} from '@/types/match';

import { BACKEND_API_BASE } from './backendBase';

const DEFAULT_BACKEND_URL = 'https://krikbuzzlive.onrender.com'; // redeploy trigger 2026-12-23 v2

// Primary backend URL (from env or default)
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.BACKEND_URL ||
  DEFAULT_BACKEND_URL ||
  BACKEND_API_BASE;

// Optional secondary backend, only used when explicitly configured via
// NEXT_PUBLIC_FALLBACK_API_URL. Without the env var there is no fallback so
// we never send production traffic to localhost.
export const FALLBACK_BACKEND_URL = process.env.NEXT_PUBLIC_FALLBACK_API_URL || '';

function toWsUrl(httpUrl: string): string {
  return httpUrl.replace(/^https/, 'wss').replace(/\/+$/, '');
}

export const API_BASE = API_URL.endsWith('/api') ? API_URL.slice(0, -4) : API_URL;
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || toWsUrl(API_BASE);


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

const REQUEST_TIMEOUT_MS = Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS) || 10_000;

function withTimeout(promise: Promise<Response>): Promise<Response> {
  return Promise.race([
    promise,
    new Promise<Response>((_, reject) =>
      setTimeout(
        () => reject(new ApiError(504, 'Request timed out', 'timeout')),
        REQUEST_TIMEOUT_MS,
      ),
    ),
  ]);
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

  // Try the primary API URL first; only fall back to the secondary URL on a
  // network-level failure. HTTP error responses (4xx/5xx) are surfaced
  // immediately instead of being masked by a second, unrelated failure.
  const urlsToTry = FALLBACK_BACKEND_URL && FALLBACK_BACKEND_URL !== API_URL
    ? [API_URL, FALLBACK_BACKEND_URL]
    : [API_URL];

  let lastError: Error | null = null;

  for (const [index, baseUrl] of urlsToTry.entries()) {
    try {
      const response = await withTimeout(
        fetch(`${baseUrl}${path}`, {
          ...options,
          headers,
          signal: null,
        }),
      );

      const rawBody = await response.text();
      let payload: Record<string, unknown> = {};
      if (rawBody) {
        try {
          payload = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          payload = {};
        }
      }

      if (!response.ok) {
        const detail =
          typeof payload.error === 'string' && payload.error
            ? payload.error
            : typeof payload.reason === 'string' && payload.reason
              ? payload.reason
              : rawBody.trim() || `Request failed (${response.status})`;
        throw new ApiError(
          response.status,
          detail,
          typeof payload.reason === 'string' ? payload.reason : undefined,
          payload,
        );
      }

      return payload as T;
    } catch (err) {
      if (err instanceof ApiError) {
        // The server answered; this is the real error, never retry.
        throw err;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      // Network failure on the last candidate URL: fall through and throw.
      if (index === urlsToTry.length - 1) {
        throw lastError;
      }
    }
  }

  throw lastError ?? new Error('Request failed');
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
