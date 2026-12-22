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
    res.status(503).json({
      status: 'error',
      database: 'mongodb',
    });
  }
});

export const healthRouter = router;
