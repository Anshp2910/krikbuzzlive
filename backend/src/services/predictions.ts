import { PredictionBucket, Prisma, PrismaClient } from '@prisma/client';

export type BucketLabel = '0-5' | '6-10' | '11+';

export interface LeaderboardEntry {
  userId: string;
  name: string;
  totalPoints: number;
  exactHits: number;
}

const LABEL_TO_BUCKET: Record<BucketLabel, PredictionBucket> = {
  '0-5': PredictionBucket.ZERO_TO_FIVE,
  '6-10': PredictionBucket.SIX_TO_TEN,
  '11+': PredictionBucket.ELEVEN_PLUS,
};

const BUCKET_TO_LABEL: Record<PredictionBucket, BucketLabel> = {
  [PredictionBucket.ZERO_TO_FIVE]: '0-5',
  [PredictionBucket.SIX_TO_TEN]: '6-10',
  [PredictionBucket.ELEVEN_PLUS]: '11+',
};

const BUCKET_ORDER: Record<PredictionBucket, number> = {
  [PredictionBucket.ZERO_TO_FIVE]: 0,
  [PredictionBucket.SIX_TO_TEN]: 1,
  [PredictionBucket.ELEVEN_PLUS]: 2,
};

export function parsePredictionBucket(value: unknown): PredictionBucket | null {
  if (typeof value !== 'string') {
    return null;
  }
  return LABEL_TO_BUCKET[value as BucketLabel] ?? null;
}

export function formatPredictionBucket(bucket: PredictionBucket): BucketLabel {
  return BUCKET_TO_LABEL[bucket];
}

export function determineRunsBucket(overRuns: number): PredictionBucket {
  if (overRuns <= 5) {
    return PredictionBucket.ZERO_TO_FIVE;
  }
  if (overRuns <= 10) {
    return PredictionBucket.SIX_TO_TEN;
  }
  return PredictionBucket.ELEVEN_PLUS;
}

export function scorePredictionBucket(
  predicted: PredictionBucket,
  actual: PredictionBucket,
): number {
  const distance = Math.abs(BUCKET_ORDER[predicted] - BUCKET_ORDER[actual]);
  if (distance === 0) {
    return 10;
  }
  if (distance === 1) {
    return 3;
  }
  return 0;
}

export type PredictionQueryClient = {
  prediction: Pick<PrismaClient['prediction'], 'findMany'>;
};

export type PredictionScoringTx = {
  prediction: Pick<Prisma.TransactionClient['prediction'], 'updateMany' | 'findMany'>;
};

export async function scoreOverPredictions(
  tx: PredictionScoringTx,
  matchId: string,
  innings: number,
  over: number,
  overRuns: number,
): Promise<{ actualBucket: PredictionBucket; updatedCount: number }> {
  const actualBucket = determineRunsBucket(overRuns);
  let updatedCount = 0;

  for (const predictedBucket of Object.values(PredictionBucket)) {
    const points = scorePredictionBucket(predictedBucket, actualBucket);
    const res = await tx.prediction.updateMany({
      where: {
        matchId,
        innings,
        over,
        bucket: predictedBucket,
      },
      data: {
        pointsAwarded: points,
      },
    });
    updatedCount += res.count;
  }

  return { actualBucket, updatedCount };
}

export async function getMatchLeaderboard(
  db: PredictionQueryClient,
  matchId: string,
  limit: number = 20,
): Promise<LeaderboardEntry[]> {
  const rows = await db.prediction.findMany({
    where: { matchId },
    select: {
      userId: true,
      pointsAwarded: true,
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  const totals = new Map<string, LeaderboardEntry>();

  for (const row of rows) {
    let entry = totals.get(row.userId);
    if (!entry) {
      entry = {
        userId: row.userId,
        name: row.user.name,
        totalPoints: 0,
        exactHits: 0,
      };
      totals.set(row.userId, entry);
    }

    if (row.pointsAwarded !== null) {
      entry.totalPoints += row.pointsAwarded;
      if (row.pointsAwarded === 10) {
        entry.exactHits += 1;
      }
    }
  }

  return Array.from(totals.values())
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) {
        return b.totalPoints - a.totalPoints;
      }
      if (b.exactHits !== a.exactHits) {
        return b.exactHits - a.exactHits;
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}
