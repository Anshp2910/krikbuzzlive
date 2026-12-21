import { Router } from 'express';
import { ExtraType, MatchStatus, Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { prisma as defaultPrisma } from '../lib/prisma';
import { redis as defaultRedisClient } from '../lib/redis';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth';
import { calculateScoreboard } from '../services/scoreboard';
import {
  formatPredictionBucket,
  getMatchLeaderboard,
  parsePredictionBucket,
} from '../services/predictions';
import {
  checkChatRateLimit,
  RateLimitRedisClient,
} from '../services/rateLimit';
import {
  moderateChatMessage,
  ModerationOptions,
} from '../services/moderation';
import { AiService, aiService as defaultAiService } from '../services/ai';
import { ReplaySafeWsHub, wsHub as defaultWsHub } from '../services/wsHub';
import {
  MatchCompletedError,
  MatchNotFoundError,
  simulateNextBall,
  SimulatorDependencies,
} from '../services/simulator';

const simulateBodySchema = z
  .object({
    runs: z.number().int().min(0).max(6).optional(),
    extras: z.number().int().min(0).max(10).optional(),
    extraType: z.nativeEnum(ExtraType).optional(),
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

export interface ChatDependencies {
  redisClient?: RateLimitRedisClient;
  moderationOptions?: ModerationOptions;
  hub?: Pick<ReplaySafeWsHub, 'publishChat'>;
  ai?: Pick<AiService, 'askMatch'>;
}

function isUniqueConstraintError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2002';
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

type MatchesRouterDb = Pick<
  PrismaClient,
  'match' | 'ball' | 'prediction' | 'chatMessage'
>;

export function createMatchesRouter(
  db: MatchesRouterDb = defaultPrisma,
  simDeps: SimulatorDependencies = {},
  chatDeps: ChatDependencies = {},
): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    try {
      const matches = await db.match.findMany({
        orderBy: { id: 'asc' },
        include: {
          balls: {
            orderBy: { seq: 'asc' },
          },
        },
      });

      const payload = matches.map(({ balls, ...match }) => ({
        ...match,
        scoreboard: calculateScoreboard(balls),
      }));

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
      const match = await db.match.findUnique({ where: { id: matchId } });
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const balls = await db.ball.findMany({
        where: {
          matchId,
          seq: { gt: since },
        },
        orderBy: { seq: 'asc' },
      });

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
      const result = await simulateNextBall(matchId, parsed.data, simDeps);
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
      const match = await db.match.findUnique({ where: { id: matchId } });
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      if (over > match.oversLimit) {
        res.status(400).json({
          error: `Over must be between 1 and ${match.oversLimit}`,
        });
        return;
      }

      if (match.status === MatchStatus.COMPLETED) {
        res.status(409).json({ error: 'Over already started' });
        return;
      }

      const [latestBall] = await db.ball.findMany({
        where: { matchId },
        orderBy: { seq: 'desc' },
        take: 1,
      });

      const currentInnings = latestBall?.innings ?? match.currentInnings;
      const currentOver = latestBall?.over ?? 0;

      if (currentInnings > innings || (currentInnings === innings && currentOver >= over)) {
        res.status(409).json({ error: 'Over already started' });
        return;
      }

      const created = await db.prediction.create({
        data: {
          matchId,
          userId,
          innings,
          over,
          bucket,
        },
      });

      res.status(201).json({
        prediction: {
          ...created,
          bucket: formatPredictionBucket(created.bucket),
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        res.status(409).json({ error: 'Already predicted for this over' });
        return;
      }
      console.error('[matches/predictions] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.get('/:id/leaderboard', async (req, res) => {
    const matchId = String(req.params.id);

    try {
      const match = await db.match.findUnique({ where: { id: matchId } });
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const leaderboard = await getMatchLeaderboard(db, matchId, 20);
      res.status(200).json({ leaderboard });
    } catch (error) {
      console.error('[matches/leaderboard] error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.get('/:id/chat', async (req, res) => {
    const matchId = String(req.params.id);

    try {
      const match = await db.match.findUnique({ where: { id: matchId } });
      if (!match) {
        res.status(404).json({ error: `Match "${matchId}" not found` });
        return;
      }

      const recent = await db.chatMessage.findMany({
        where: { matchId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          user: {
            select: {
              name: true,
            },
          },
        },
      });

      const messages = recent.reverse().map((m) => ({
        id: m.id,
        matchId: m.matchId,
        userId: m.userId,
        userName: m.user.name,
        text: m.text,
        createdAt: m.createdAt.toISOString(),
      }));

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
      const match = await db.match.findUnique({ where: { id: matchId } });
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

      const moderation = await moderateChatMessage(text, chatDeps.moderationOptions);
      if (moderation.flagged) {
        res.status(422).json({
          error: 'Message blocked by moderation',
          reason: moderation.reason,
        });
        return;
      }

      const saved = await db.chatMessage.create({
        data: {
          matchId,
          userId: user.id,
          text,
        },
      });

      const message = {
        id: saved.id,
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
      const ai = chatDeps.ai ?? defaultAiService;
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

export const matchesRouter = createMatchesRouter();
