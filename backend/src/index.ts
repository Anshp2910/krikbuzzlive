import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { redis, redisPub, redisSub } from './lib/redis';
import { wsHub } from './services/wsHub';
import { demoSimulator } from './services/simulator';

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);

  await Promise.allSettled([
    redis.connect(),
    redisPub.connect(),
    redisSub.connect(),
  ]);

  await wsHub.initPubSub();
  wsHub.attach(server);
  demoSimulator.start();

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Krikbuzz backend listening on http://0.0.0.0:${env.PORT}`);
  });

  const shutdown = async () => {
    demoSimulator.stop();
    await wsHub.close();
    server.close(async () => {
      await Promise.allSettled([
        prisma.$disconnect(),
        redis.quit(),
        redisPub.quit(),
        redisSub.quit(),
      ]);
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((error) => {
  console.error('Failed to start backend server:', error);
  process.exit(1);
});
