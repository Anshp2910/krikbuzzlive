import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { wsHub } from './services/wsHub';
import {
  demoSimulator,
  simulateNextBall,
} from './services/simulator';
import { MatchDocument } from './routes/matches';
import { ObjectId } from 'mongodb';
import { getDb } from './db/mongodb';

async function seedDemoMatch(): Promise<void> {
  try {
    const matchColl = getDb().collection<MatchDocument>('matches');
    const existing = await matchColl.findOne({ slug: 'demo' });
    if (existing) {
      console.log('[seedDemoMatch] demo match already exists');
      return;
    }

    await matchColl.insertOne({
      _id: new ObjectId(),
      teamA: 'Mumbai Mavericks',
      teamB: 'Chennai Chargers',
      status: 'LIVE',
      currentInnings: 1,
      currentSeq: 0,
      oversLimit: 20,
      createdAt: new Date(),
      slug: 'demo',
    });
    console.log('[seedDemoMatch] seeded demo match');
  } catch (error) {
    console.error('[seedDemoMatch] failed:', error);
  }
}

import { validateDatabaseUrl } from './lib/db';
import { connectMongoDB, disconnectMongoDB } from './db/mongodb';

async function bootstrap() {
  validateDatabaseUrl();

  await connectMongoDB();

  await seedDemoMatch();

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
