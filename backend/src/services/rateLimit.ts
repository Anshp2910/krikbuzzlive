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

export async function checkChatRateLimit(
  userId: string,
  redisClient: RateLimitRedisClient = defaultRedis,
  maxMessages: number = CHAT_RATE_LIMIT_MAX,
  windowSeconds: number = CHAT_RATE_LIMIT_WINDOW_SECONDS,
): Promise<RateLimitResult> {
  const key = `krikbuzz:ratelimit:chat:${userId}`;

  if (redisClient.status === 'ready') {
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
      allowed: count <= maxMessages,
      count,
      remaining: Math.max(0, maxMessages - count),
    };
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
      remaining: maxMessages - 1,
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= maxMessages,
    count: existing.count,
    remaining: Math.max(0, maxMessages - existing.count),
  };
}
