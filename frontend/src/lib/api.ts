import {
  AuthState,
  Ball,
  ChatMessage,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucketLabel,
  Scoreboard,
} from '@/types/match';

const DEFAULT_BACKEND_URL = 'https://krikbuzzlive.onrender.com';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.BACKEND_URL ||
  DEFAULT_BACKEND_URL;

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
    (new URL(DEFAULT_BACKEND_URL).protocol.replace('http', 'ws') + '//' +
    DEFAULT_BACKEND_URL.replace(/^https?:\/\//, '')).replace(/\/+$/, '');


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

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    reason?: string;
    answer?: string;
  };

  try {
    if (!response.ok) {
      let detail: string | undefined;
      try {
        const body = await response.json() as { error?: string; reason?: string };
        detail = body.error ?? undefined;
        throw new ApiError(
          response.status,
          detail ?? `Request failed (${response.status})`,
          body.reason,
          body as Record<string, unknown>,
        );
      } catch (firstParse) {
        const text = (await response.text().catch(() => ''));
        const fallbackDetail = text.trim() || `Request failed (${response.status})`;
        throw new ApiError(response.status, fallbackDetail, undefined, undefined);
      }
    }
    return (await response.json()) as T;
  } catch (parseError) {
    throw new ApiError(
      (parseError instanceof Response ? parseError.status : 0) || 0,
      `Request failed (${(parseError instanceof Response ? parseError.status : 'unknown')})`,
      undefined,
      undefined,
    );
  }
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
