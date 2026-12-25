import Redis from 'ioredis';
import { env } from '../config/env';

function createRedisClient(name: string): Redis {
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    // Keep retrying with a bounded backoff so a Redis outage does not spam
    // connection attempts or permanently kill the client.
    retryStrategy: (times) => Math.min(times * 500, 5_000),
    enableOfflineQueue: false,
  });

  // Rate-limit error logging: Redis being down is a supported degraded mode
  // (callers fall back to in-memory windows / local WS dispatch), so do not
  // flood the logs on every retry.
  let lastErrorLogAt = 0;
  client.on('error', (err) => {
    const now = Date.now();
    if (now - lastErrorLogAt > 30_000) {
      lastErrorLogAt = now;
      console.warn(`[redis:${name}] connection error:`, err.message);
    }
  });

  // Kick the connection off immediately; every consumer guards on
  // `client.status === 'ready'` and degrades gracefully when Redis is absent.
  void client.connect().catch((error) => {
    console.warn(`[redis:${name}] initial connect failed:`, error.message);
  });

  return client;
}

export const redis = createRedisClient('main');
export const redisPub = createRedisClient('pub');
export const redisSub = createRedisClient('sub');
