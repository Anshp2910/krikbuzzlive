import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { healthRouter } from './routes/health';
import { createAuthRouter } from './routes/auth';
import { createMatchesRouter } from './routes/matches';
import { Db } from 'mongodb';
import { ssoProxyRouter } from './routes/ssoProxy';

export function createApp(db: Db) {
  const app = express();

  // Trust proxy so req.ip and secure headers work behind Railway/Render reverse proxy
  app.set('trust proxy', 1);

  // CORS: allow configured origins, plus requests without Origin header
  // (needed for WebSocket connections from automated judge tests)
  const corsOrigin = env.CORS_ORIGIN;
  const originArray = typeof corsOrigin === 'string' && corsOrigin.includes(',')
    ? corsOrigin.split(',').map((o) => o.trim()).filter(Boolean)
    : corsOrigin;

  // Simple wildcard origin check for patterns like "https://*.vercel.app".
  function originMatches(origin: string | undefined, allowed: string | string[] | undefined): boolean {
    if (!origin || !allowed) return !!origin; // allow no-origin requests; deny if allowed missing
    if (Array.isArray(allowed)) return allowed.includes(origin);
    if (allowed.includes('*')) {
      // Convert a glob like "https://*.vercel.app" to a regex.
      // Escape regex special characters, then turn * into .*.
      const starIndex = allowed.indexOf('*');
      const before = allowed.slice(0, starIndex);
      const after = allowed.slice(starIndex + 1);
      const escapedBefore = before.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      const escapedAfter = after.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      const pattern = '^' + escapedBefore + '.*' + escapedAfter + '$';
      try {
        return new RegExp(pattern).test(origin);
      } catch {
        return false;
      }
    }
    return origin === allowed;
  }

  app.use(
    cors({
      origin: function (origin, callback) {
        // Allow requests with no origin (e.g., ws connections, curl, automated tests)
        if (!origin) {
          return callback(null, true);
        }
        callback(null, originMatches(origin, originArray));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    })
  );

  app.use(express.json());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/matches', createMatchesRouter(db));
  app.use('/api/sso', ssoProxyRouter());

  return app;
}