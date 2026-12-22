import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { wsHub } from './services/wsHub';
import { demoSimulator } from './services/simulator';
import { validateDatabaseUrl } from './lib/db';
import { connectMongoDB, disconnectMongoDB } from './db/mongodb';

async function bootstrap() {
  validateDatabaseUrl();

  await connectMongoDB();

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
    await disconnectMongoDB();
    server.close(() => {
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
