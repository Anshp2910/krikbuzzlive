import { Router } from 'express';
import { ObjectId, Db, Collection, ClientSession } from 'mongodb';
import { z } from 'zod';
import { getDb, startSession } from '../db/mongodb';
import { redis as defaultRedisClient } from '../lib/redis';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth';
import { ExtraType } from '../services/scoreboard';
import {
  formatPredictionBucket,
  getMatchLeaderboard,
  parsePredictionBucket,
  PredictionBucket,
} from '../services/predictions';
import {
  checkChatRateLimit,
  checkRateLimit,
  RateLimitRedisClient,
} from '../services/rateLimit';
import type { RateLimitResult } from '../services/rateLimit';
import { AiService, getAiService as getDefaultAiService } from '../services/ai';
import {
  getModerationService,
  ModerationOptions,
} from '../services/moderation';
import { ReplaySafeWsHub, wsHub as defaultWsHub } from '../services/wsHub';
import {
  simulateNextBall,
  MatchNotFoundError,
  MatchCompletedError,
} from '../services/simulator';

const EXTRA_TYPE_VALUES = ['NONE', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE'] as const;
const simulateBodySchema = z
  .object({
    runs: z.number().int().min(0).max(6).optional(),
    extras: z.number().int().min(0).max(10).optional(),
    extraType: z.enum(EXTRA_TYPE_VALUES).optional(),
    isLegal: z.boolean().optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.string().min(1).max(50).nullable().optional(),
    striker: z.string().trim().min(1).max(80).optional(),
    nonStriker: z.string().trim().min(1).max(80).optional(),
    bowler: z.string().trim().min(1).max(80).optional(),
    commentary: z.string().trim().max(500).optional(),
  })
  .optional();

const predictionBodySchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1),
  bucket: z.string(),
});

const chatBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message text cannot be empty')
    .max(500, 'Message cannot exceed 500 characters'),
});

const askBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question cannot be empty')
    .max(500, 'Question cannot exceed 500 characters'),
});

const ASK_RATE_LIMIT_MAX = 10;
const ASK_RATE_LIMIT_WINDOW_SECONDS = 60;

export interface ChatDependencies {
  redisClient?: RateLimitRedisClient;
  moderationOptions?: ModerationOptions;
  hub?: Pick<ReplaySafeWsHub, 'publishChat'>;
  ai?: Pick<AiService, 'askMatch'>;
}

export type { RateLimitResult };

type MatchesRouterDb = {
  match: Collection<MatchDocument>;
  ball: Collection<BallDocument>;
  prediction: Collection<PredictionDocument>;
  chatMessage: Collection<ChatMessageDocument>;
  user: Collection<UserDocument>;
  startSession: () => Promise<ClientSession>;
  endSession: (session: ClientSession) => Promise<void>;
};

const matchCollection = (db: Db): Collection<MatchDocument> =>
  db.collection('matches');
const ballCollection = (db: Db): Collection<BallDocument> =>
  db.collection('balls');
const predictionCollection = (db: Db): Collection<PredictionDocument> =>
  db.collection('predictions');
const chatMessageCollection = (db: Db): Collection<ChatMessageDocument> =>
  db.collection('chat_messages');
const userCollection = (db: Db): Collection<UserDocument> =>
  db.collection('users');

export interface MatchDocument {
  _id: ObjectId;
  teamA: string;
  teamB: string;
  status: string;
  currentInnings: number;
  currentSeq: number;
  oversLimit: number;
  createdAt: Date;
  slug?: string;
}

export interface BallDocument {
  _id: ObjectId;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  striker: string;
  nonStriker: string;
  bowler: string;
  commentary: string | null;
  createdAt: Date;
}

export interface PredictionDocument {
  _id: ObjectId;
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  pointsAwarded: number | null;
  createdAt: Date;
}

export interface ChatMessageDocument {
  _id: ObjectId;
  matchId: string;
  userId: string;
  userName?: string;
  text: string;
  createdAt: Date;
}

export interface UserDocument {
  _id: ObjectId;
  email: string;
  name: string;
  role: 'ADMIN' | 'FAN';
  passwordHash: string;
  createdAt: Date;
}

export function createMatchesRouter(
  db: ReturnType<typeof getDb>,
  simDeps: import('../services/simulator').SimulatorDependencies = {},
  chatDeps: ChatDependencies = {},
): Router {
  const router = Router();

  const matchesDb: MatchesRouterDb = {
    match: matchCollection(db),
    ball: ballCollection(db),
    prediction: predictionCollection(db),
    chatMessage: chatMessageCollection(db),
    user: userCollection(db),
    startSession: () => startSession(),
    endSession: (session: ClientSession) => session.endSession(),
  };

  router.get('/', async (_req, res) => {
    try {
      const matches = await matchesDb.match.find({}).sort({ _id: 1 }).toArray();
      const payload = matches.map((match) => {
        const matchDoc = match as unknown as MatchDocument;
        const balls = (async () => {
          return await matchesDb.ball
            .find({ matchId: matchDoc.slug ?? matchDoc._id.toHexString() })
            .sort({ seq: 1 })
            .toArray();
        })();
        return {
          id: matchDoc.slug ?? matchDoc._id.toHexString(),
          teamA: matchDoc.teamA,
          teamB: matchDoc.teamB,
          status: matchDoc.status,
          currentInnings: matchDoc.currentInnings,
          currentSeq: matchDoc.currentSeq,
          oversLimit: matchDoc.oversLimit,
          balls,
        };
      });

      res.status(200).json({ matches: payload });
    } catch (error) {
      console.error('[matches/list] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.get('/:id/balls', async (req, res) => {
    const matchId = String(req.params.id);
    const rawSince = req.query.since;

    let since = 0;
    if (rawSince !== undefined) {
      if (typeof rawSince !== 'string' || !/^\d+$/.test(rawSince)) {
        res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer' });
        return;
      }
      since = Number.parseInt(rawSince, 10);
    }

    try {
      const match = await matchesDb.match.findOne({ slug: matchId });
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const balls = await matchesDb.ball
        .find({
          matchId,
          seq: { $gt: since },
        })
        .sort({ seq: 1 })
        .toArray();

      res.status(200).json({ balls });
    } catch (error) {
      console.error('[matches/balls] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    const matchId = String(req.params.id);
    const parsed = simulateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid simulation payload',
      });
      return;
    }

    try {
      const result = await simulateNextBall(
        matchId,
        parsed.data,
        simDeps,
      );
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof MatchNotFoundError) {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error instanceof MatchCompletedError) {
        res.status(409).json({ error: error.message });
        return;
      }
      console.error('[matches/simulate] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/:id/predictions', requireAuth, async (req: AuthenticatedRequest, res) => {
    const matchId = String(req.params.id);
    const parsed = predictionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid prediction payload',
      });
      return;
    }

    const bucket = parsePredictionBucket(parsed.data.bucket);
    if (!bucket) {
      res.status(400).json({
        error: 'Invalid bucket. Must be one of "0-5", "6-10", "11+"',
      });
      return;
    }

    const { innings, over } = parsed.data;
    const userId = req.user!.id;

    try {
      if (!/^[0-9a-fA-F]{24}$/.test(matchId)) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }
      const match = await matchesDb.match.findOne({ _id: new ObjectId(matchId) });
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      if (over > (match as unknown as MatchDocument).oversLimit) {
        res.status(400).json({
          error: `Over must be between 1 and ${(match as unknown as MatchDocument).oversLimit}`,
        });
        return;
      }

      if ((match as unknown as MatchDocument).status === 'COMPLETED') {
        res.status(409).json({ error: 'Over already started' });
        return;
      }

      const latestBall = await matchesDb.ball
        .find({ matchId })
        .sort({ seq: -1 })
        .limit(1)
        .toArray();

      const currentInnings = latestBall[0]?.innings ?? (match as unknown as MatchDocument).currentInnings;
      const currentOver = latestBall[0]?.over ?? 0;

      if (currentInnings > innings || (currentInnings === innings && currentOver >= over)) {
        res.status(409).json({ error: 'Over already started' });
        return;
      }

      // Friendly duplicate check; the unique index on
      // (matchId, userId, innings, over) is the race-safe backstop.
      const existingPrediction = await matchesDb.prediction.findOne({
        matchId,
        userId,
        innings,
        over,
      });
      if (existingPrediction) {
        res.status(409).json({ error: 'Prediction already submitted for this over' });
        return;
      }

      const bucketValue = parsePredictionBucket(parsed.data.bucket);
      if (!bucketValue) {
        res.status(400).json({ error: 'Invalid bucket' });
        return;
      }
      const createdDoc = await matchesDb.prediction.insertOne({
        _id: new ObjectId(),
        matchId,
        userId,
        innings,
        over,
        bucket: bucketValue,
        pointsAwarded: null,
        createdAt: new Date(),
      });
      const created = createdDoc as unknown as PredictionDocument;

      res.status(201).json({
        prediction: {
          ...created,
          bucket: formatPredictionBucket(created.bucket),
        },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: number }).code === 11000
      ) {
        // Unique index violation: concurrent double-submit.
        res.status(409).json({ error: 'Prediction already submitted for this over' });
        return;
      }
      console.error('[matches/predictions] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.get('/:id/leaderboard', async (req, res) => {
    const matchId = String(req.params.id);

    try {
      const match = await findMatchBySlugOrId(matchesDb.match, matchId);
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const resolvedMatchId = match.slug ?? match._id.toHexString();
      const leaderboard = await getMatchLeaderboard(
        { predictionCollection: matchesDb.prediction },
        resolvedMatchId,
        20,
      );
      res.status(200).json({ leaderboard });
    } catch (error) {
      console.error('[matches/leaderboard] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.get('/:id/chat', async (req, res) => {
    const matchId = String(req.params.id);

    try {
      const match = await findMatchBySlugOrId(matchesDb.match, matchId);
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const resolvedMatchId = match.slug ?? match._id.toHexString();

      const recent = await matchesDb.chatMessage
        .find({ matchId: resolvedMatchId })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray();

      const messages = recent
        .slice()
        .reverse()
        .map((m) => {
          const doc = m as unknown as ChatMessageDocument;
          return {
            id: doc._id.toHexString(),
            matchId: doc.matchId,
            userId: doc.userId,
            userName: doc.userName ?? 'anonymous',
            text: doc.text,
            createdAt: doc.createdAt.toISOString(),
          };
        });

      res.status(200).json({ messages });
    } catch (error) {
      console.error('[matches/chat:get] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/:id/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    const matchId = String(req.params.id);
    const parsed = chatBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid chat payload',
      });
      return;
    }

    const user = req.user!;
    const text = parsed.data.text;

    try {
      const match = await findMatchBySlugOrId(matchesDb.match, matchId);
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const rateLimit = await checkChatRateLimit(
        user.id,
        chatDeps.redisClient ?? defaultRedisClient,
      );
      if (!rateLimit.allowed) {
        res.status(429).json({
          error: 'Rate limit exceeded: max 5 messages per 10s',
        });
        return;
      }

      const service = getModerationService();
      const moderation = await service.moderate(text);
      if (moderation.flagged) {
        res.status(422).json({
          error: 'Message blocked by moderation',
          reason: moderation.reason,
        });
        return;
      }

      const resolvedMatchId = match.slug ?? match._id.toHexString();
      const savedDoc = await matchesDb.chatMessage.insertOne({
        _id: new ObjectId(),
        matchId: resolvedMatchId,
        userId: user.id,
        userName: user.name,
        text,
        createdAt: new Date(),
      });
      const saved = savedDoc as unknown as ChatMessageDocument;

      const message = {
        id: saved._id.toHexString(),
        matchId: saved.matchId,
        userId: saved.userId,
        userName: user.name,
        text: saved.text,
        createdAt: saved.createdAt.toISOString(),
      };

      const hub = chatDeps.hub ?? defaultWsHub;
      await hub.publishChat(matchId, message);

      res.status(201).json({ message });
    } catch (error) {
      console.error('[matches/chat:post] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/:id/ask', async (req, res) => {
    const matchId = String(req.params.id);
    const parsed = askBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid question payload',
      });
      return;
    }

    try {
      // The AI endpoints cost money per call and are unauthenticated, so they
      // are rate limited per IP before any AI work happens.
      const rateLimit = await checkRateLimit(
        'ask',
        req.ip ?? 'unknown',
        chatDeps.redisClient ?? defaultRedisClient,
        ASK_RATE_LIMIT_MAX,
        ASK_RATE_LIMIT_WINDOW_SECONDS,
      );
      if (!rateLimit.allowed) {
        res.status(429).json({
          error: `Rate limit exceeded: max ${ASK_RATE_LIMIT_MAX} questions per minute`,
        });
        return;
      }

      const ai = chatDeps.ai ?? getDefaultAiService();
      const answer = await ai.askMatch(matchId, parsed.data.question);
      if (answer === null) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      res.status(200).json({ answer });
    } catch (error) {
      console.error('[matches/ask] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

async function findMatchBySlugOrId(
  matchCollection: Collection<MatchDocument>,
  matchId: string,
): Promise<MatchDocument | null> {
  if (/^[0-9a-fA-F]{24}$/.test(matchId)) {
    return matchCollection.findOne({ _id: new ObjectId(matchId) });
  }
  return matchCollection.findOne({ slug: matchId });
}

