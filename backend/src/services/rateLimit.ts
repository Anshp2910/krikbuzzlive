import type Redis from 'ioredis';
import { redis as defaultRedis } from '../lib/redis';

export const CHAT_RATE_LIMIT_MAX = 5;
export const CHAT_RATE_LIMIT_WINDOW_SECONDS = 10;

export type RateLimitRedisClient = Pick<Redis, 'status' | 'incr' | 'expire' | 'ttl'>;

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
}

const memoryWindows = new Map<string, { count: number; expiresAt: number }>();

/**
 * Fixed-window rate limiter keyed by `krikbuzz:ratelimit:<scope>:<identifier>`.
 *
 * Uses Redis when it is connected (shared across instances); otherwise falls
 * back to an in-memory window so the app keeps working in degraded/local mode.
 * Redis command failures also degrade to the in-memory window instead of
 * failing the request.
 */
export async function checkRateLimit(
  scope: string,
  identifier: string,
  redisClient: RateLimitRedisClient = defaultRedis,
  maxEvents: number = CHAT_RATE_LIMIT_MAX,
  windowSeconds: number = CHAT_RATE_LIMIT_WINDOW_SECONDS,
): Promise<RateLimitResult> {
  const key = `krikbuzz:ratelimit:${scope}:${identifier}`;

  if (redisClient.status === 'ready') {
    try {
      const count = await redisClient.incr(key);
      if (count === 1) {
        await redisClient.expire(key, windowSeconds);
      } else {
        const ttl = await redisClient.ttl(key);
        if (ttl === -1) {
          await redisClient.expire(key, windowSeconds);
        }
      }

      return {
        allowed: count <= maxEvents,
        count,
        remaining: Math.max(0, maxEvents - count),
      };
    } catch {
      // Redis dropped mid-command: fall through to the in-memory window.
    }
  }

  // Fallback when Redis is not connected (e.g. degraded local startup).
  const now = Date.now();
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
  redisClient: RateLimitRedisClient = defaultRedis,
  maxMessages: number = CHAT_RATE_LIMIT_MAX,
  windowSeconds: number = CHAT_RATE_LIMIT_WINDOW_SECONDS,
): Promise<RateLimitResult> {
  return checkRateLimit('chat', userId, redisClient, maxMessages, windowSeconds);
}
