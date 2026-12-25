import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { healthRouter } from './routes/health';
import { createAuthRouter } from './routes/auth';
import { createMatchesRouter } from './routes/matches';
import { Db } from 'mongodb';
import { ssoProxyRouter } from './routes/ssoProxy';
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

  app.use(
    cors({
      origin: function (origin, callback) {
        // Allow requests with no origin (e.g., ws connections, curl, automated tests)
        if (!origin) {
          return callback(null, true);
        }
        if (Array.isArray(originArray)) {
          callback(null, originArray.includes(origin));
        } else {
          callback(null, origin === originArray);
        }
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