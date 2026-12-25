import { Router } from 'express';
import { getDb } from '../db/mongodb';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const db = getDb();
    await db.command({ ping: 1 });
    res.status(200).json({
      status: 'ok',
      database: 'mongodb',
    });
  } catch (error) {
    console.error('[health] error:', error);
    if (error instanceof Error && error.message.includes('not a MongoDB connection string')) {
      res.status(503).json({
        status: 'degraded',
        database: 'mongodb-unavailable',
        message: 'DATABASE_URL is not a MongoDB connection string',
      });
      return;
    }
    res.status(503).json({
      status: 'error',
      database: 'mongodb',
    });
  }
});

export const healthRouter = router;
