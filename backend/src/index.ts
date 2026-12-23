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
import bcrypt from 'bcryptjs';

interface UserSeed {
  email: string;
  name: string;
  password: string;
  role: 'FAN' | 'ADMIN';
}

const DEMO_USERS: UserSeed[] = [
  { email: 'fan@krikbuzz.live', name: 'Fan', password: 'fan123', role: 'FAN' },
  { email: 'admin@krikbuzz.live', name: 'Admin', password: 'admin123', role: 'ADMIN' },
];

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

async function seedDemoUsers(): Promise<void> {
  try {
    const usersColl = getDb().collection('users');
    for (const u of DEMO_USERS) {
      const existing = await usersColl.findOne({ email: u.email });
      if (existing) {
        // Upgrade role if needed (e.g. signup created FAN, need ADMIN)
        if (existing.role !== u.role) {
          await usersColl.updateOne(
            { email: u.email },
            { $set: { role: u.role } },
          );
          console.log(`[seedDemoUsers] upgraded ${u.email} to ${u.role}`);
        }
        continue;
      }
      const passwordHash = await bcrypt.hash(u.password, 10);
      await usersColl.insertOne({
        _id: new ObjectId(),
        email: u.email,
        name: u.name,
        passwordHash,
        role: u.role,
        createdAt: new Date(),
      });
      console.log(`[seedDemoUsers] seeded ${u.email} (${u.role})`);
    }
  } catch (error) {
    console.error('[seedDemoUsers] failed:', error);
  }
}

import { validateDatabaseUrl } from './lib/db';
import { connectMongoDB, disconnectMongoDB } from './db/mongodb';

async function bootstrap() {
  validateDatabaseUrl();

  await connectMongoDB();

  await seedDemoMatch();
  await seedDemoUsers();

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
