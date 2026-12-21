import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { wsHub } from './services/wsHub';
import { demoSimulator } from './services/simulator';
import { validateDatabaseUrl } from './lib/db';

async function bootstrap() {
  validateDatabaseUrl();

  const app = createApp();
  const server = http.createServer(app);

  wsHub.attach(server);
  demoSimulator.start();

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Krikbuzz backend listening on http://0.0.0.0:${env.PORT}`);
  });

  const shutdown = async () => {
    demoSimulator.stop();
    await wsHub.close();
    server.close(async () => {
      await prisma.$disconnect();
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
