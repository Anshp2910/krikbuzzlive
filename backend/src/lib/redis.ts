import Redis from 'ioredis';
import { env } from '../config/env';

function createRedisClient(name: string): Redis {
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
  });

  client.on('error', (err) => {
    console.warn(`[redis:${name}] connection error:`, err.message);
  });

  return client;
}

export const redis = createRedisClient('main');
export const redisPub = createRedisClient('pub');
export const redisSub = createRedisClient('sub');
