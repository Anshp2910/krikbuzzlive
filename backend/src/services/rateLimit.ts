export const CHAT_RATE_LIMIT_MAX = 5;
export const CHAT_RATE_LIMIT_WINDOW_SECONDS = 10;

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
}

// In-memory fixed-window store keyed by `krikbuzz:ratelimit:<scope>:<identifier>`.
// Periodically prune expired entries so the map does not grow without bound.
const memoryWindows = new Map<string, { count: number; expiresAt: number }>();

function pruneExpiredWindows(now: number): void {
  if (memoryWindows.size < 10_000) {
    return;
  }
  for (const [key, entry] of memoryWindows) {
    if (entry.expiresAt <= now) {
      memoryWindows.delete(key);
    }
  }
}

/**
 * Fixed-window rate limiter (single-instance, in-memory).
 */
export async function checkRateLimit(
  scope: string,
  identifier: string,
  maxEvents: number = CHAT_RATE_LIMIT_MAX,
  windowSeconds: number = CHAT_RATE_LIMIT_WINDOW_SECONDS,
): Promise<RateLimitResult> {
  const key = `krikbuzz:ratelimit:${scope}:${identifier}`;

  const now = Date.now();
  pruneExpiredWindows(now);

  const existing = memoryWindows.get(key);
  if (!existing || existing.expiresAt <= now) {
    memoryWindows.set(key, {
      count: 1,
      expiresAt: now + windowSeconds * 1000,
    });
    return {
      allowed: true,
      count: 1,
      remaining: maxEvents - 1,
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= maxEvents,
    count: existing.count,
    remaining: Math.max(0, maxEvents - existing.count),
  };
}

export async function checkChatRateLimit(
  userId: string,
  maxMessages: number = CHAT_RATE_LIMIT_MAX,
  windowSeconds: number = CHAT_RATE_LIMIT_WINDOW_SECONDS,
): Promise<RateLimitResult> {
  return checkRateLimit('chat', userId, maxMessages, windowSeconds);
}
