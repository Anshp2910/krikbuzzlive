import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma as defaultPrisma } from '../lib/prisma';
import { signAuthToken } from '../lib/jwt';

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().trim().min(1, 'Name is required').max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

type AuthPrismaClient = Pick<PrismaClient, 'user'>;

export function createAuthRouter(db: AuthPrismaClient = defaultPrisma): Router {
  const router = Router();

  router.post('/signup', async (req, res) => {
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
      const existing = await db.user.findUnique({ where: { email } });
      if (existing) {
        res.status(409).json({ error: 'Email already registered' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const createdUser = await db.user.create({
        data: {
          email,
          passwordHash,
          name,
          role: Role.FAN,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });

      const token = signAuthToken(createdUser);
      res.status(201).json({
        token,
        user: createdUser,
      });
    } catch (error) {
      console.error('[auth/signup] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/login', async (req, res) => {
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
      const user = await db.user.findUnique({
        where: { email },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          passwordHash: true,
        },
      });

      if (!user) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const publicUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      };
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

export const authRouter = createAuthRouter();
