import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { ObjectId, Db, Collection } from 'mongodb';
import { z } from 'zod';
import { signAuthToken, AuthUser } from '../lib/jwt';
import { checkRateLimit } from '../services/rateLimit';
import { redis as defaultRedisClient } from '../lib/redis';

const AUTH_RATE_LIMIT_MAX = 10;
const AUTH_RATE_LIMIT_WINDOW_SECONDS = 60;

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().trim().min(1, 'Name is required').max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const ROLE_FAN = 'FAN';

interface UserDocument {
  _id: ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  role: 'FAN' | 'ADMIN';
  createdAt: Date;
}

const usersCollection = (db: Db): Collection<UserDocument> =>
  db.collection<UserDocument>('users');

function toPublicUser(doc: UserDocument): AuthUser {
  return {
    id: doc._id.toHexString(),
    email: doc.email,
    name: doc.name,
    role: doc.role,
  };
}

export function createAuthRouter(db: Db): Router {
  const router = Router();

  router.post('/signup', async (req, res) => {
    // Brute-force / spam protection, checked before any bcrypt work.
    const rateLimit = await checkRateLimit(
      'auth',
      req.ip ?? 'unknown',
      defaultRedisClient,
      AUTH_RATE_LIMIT_MAX,
      AUTH_RATE_LIMIT_WINDOW_SECONDS,
    );
    if (!rateLimit.allowed) {
      res.status(429).json({
        error: `Rate limit exceeded: max ${AUTH_RATE_LIMIT_MAX} attempts per minute`,
      });
      return;
    }

    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request payload',
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const { password, name } = parsed.data;

    try {
      const users = usersCollection(db);
      const existing = await users.findOne({ email });
      if (existing) {
        res.status(409).json({ error: 'Email already registered' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const created: UserDocument = {
        _id: new ObjectId(),
        email,
        passwordHash,
        name,
        role: ROLE_FAN,
        createdAt: new Date(),
      };

      await users.insertOne(created);

      const createdDoc = await users.findOne({ _id: created._id });

      if (!createdDoc) {
        res.status(500).json({ error: 'Internal server error' });
        return;
      }

      const token = signAuthToken(toPublicUser(createdDoc as UserDocument));
      res.status(201).json({
        token,
        user: toPublicUser(createdDoc as UserDocument),
      });
    } catch (error) {
      console.error('[auth/signup] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/login', async (req, res) => {
    // Brute-force protection: checked before password comparison so attackers
    // cannot burn bcrypt CPU or guess passwords without bound.
    const rateLimit = await checkRateLimit(
      'auth',
      req.ip ?? 'unknown',
      defaultRedisClient,
      AUTH_RATE_LIMIT_MAX,
      AUTH_RATE_LIMIT_WINDOW_SECONDS,
    );
    if (!rateLimit.allowed) {
      res.status(429).json({
        error: `Rate limit exceeded: max ${AUTH_RATE_LIMIT_MAX} attempts per minute`,
      });
      return;
    }

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request payload',
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const { password } = parsed.data;

    try {
      const users = usersCollection(db);
      const user = await users.findOne(
        { email },
        { projection: { passwordHash: 1, _id: 1, email: 1, name: 1, role: 1 } },
      );

      if (!user) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const publicUser = toPublicUser(user as UserDocument);
      const token = signAuthToken(publicUser);

      res.status(200).json({
        token,
        user: publicUser,
      });
    } catch (error) {
      console.error('[auth/login] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

