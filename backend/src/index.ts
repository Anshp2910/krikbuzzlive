import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { wsHub } from './services/wsHub';
import {
  demoSimulator,
} from './services/simulator';
import { MatchDocument } from './routes/matches';
import { ObjectId } from 'mongodb';
import {
  getDb,
  connectMongoDB,
  disconnectMongoDB,
} from './db/mongodb';
import { validateDatabaseUrl } from './lib/db';
import { ensureIndexes } from './db/indexes';
import bcrypt from 'bcryptjs';

interface UserSeed {
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
}

const DEMO_USERS: UserSeed[] = [
  { email: 'fan@krikbuzz.live', name: 'Fan', role: 'FAN' },
  { email: 'admin@krikbuzz.live', name: 'Admin', role: 'ADMIN' },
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
    const isProduction = process.env.NODE_ENV === 'production';
    const seedEnabled = process.env.SEED_DEMO_USERS
      ? process.env.SEED_DEMO_USERS === 'true'
      : !isProduction;

    if (!seedEnabled) {
      console.log('[seedDemoUsers] skipped (SEED_DEMO_USERS is disabled)');
      return;
    }

    // In production, demo credentials must be provided explicitly as strong
    // secrets. Dev keeps the convenient defaults.
    const fanPassword = process.env.DEMO_FAN_PASSWORD ?? (isProduction ? '' : 'fan123');
    const adminPassword = process.env.DEMO_ADMIN_PASSWORD ?? (isProduction ? '' : 'admin123');

    if (fanPassword.length < 12 || adminPassword.length < 12) {
      console.warn(
        '[seedDemoUsers] skipped: set DEMO_FAN_PASSWORD and DEMO_ADMIN_PASSWORD ' +
          '(min 12 characters each) to seed demo users in production',
      );
      return;
    }

    const usersColl = getDb().collection('users');
    for (const u of DEMO_USERS) {
      const password = u.role === 'FAN' ? fanPassword : adminPassword;
      const existing = await usersColl.findOne({ email: u.email });
      if (existing) {
        // Never silently promote an existing account to ADMIN: an attacker who
        // registers the demo email first would otherwise gain admin rights on
        // the next boot. Only flag mismatches for manual review.
        if (existing.role !== u.role) {
          console.warn(
            `[seedDemoUsers] role mismatch for ${u.email}: existing=${existing.role} expected=${u.role} (not auto-changing)`,
          );
        }
        continue;
      }
      const passwordHash = await bcrypt.hash(password, 10);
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

async function bootstrap() {
  const databaseUrlIsMongo = env.DATABASE_URL.startsWith('mongodb://') || env.DATABASE_URL.startsWith('mongodb+srv://');
  if (databaseUrlIsMongo) {
    validateDatabaseUrl();
  } else if (env.DATABASE_URL_LOOKS_LIKE_POSTGRES) {
    console.warn(
      '[bootstrap] DATABASE_URL looks like a PostgreSQL URL but the app now uses MongoDB. ' +
        'If this is a legacy value, correct DATABASE_URL and restart.',
    );
  }

  const mongoDb = await connectMongoDB();
  if (databaseUrlIsMongo) {
    await ensureIndexes(mongoDb);
  }

  // Wired MongoDB path: use the real connection.
  // Degraded PostgreSQL-path: the placeholder DB is in-memory and read-only;
  // the rest of the app still starts so the deployment does not crash before the
  // env var is corrected.
  const db = mongoDb;

  if (databaseUrlIsMongo) {
    await ensureIndexes(db);
    await seedDemoMatch();
    await seedDemoUsers();
  }

  const app = createApp(db);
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
