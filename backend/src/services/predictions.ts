// Prediction bucket types - using strings directly instead of Prisma enums
export type PredictionBucket = 'ZERO_TO_FIVE' | 'SIX_TO_TEN' | 'ELEVEN_PLUS';
export type BucketLabel = '0-5' | '6-10' | '11+';
export interface LeaderboardEntry {
  userId: string;
  name: string;
  totalPoints: number;
  exactHits: number;
}

const LABEL_TO_BUCKET: Record<BucketLabel, PredictionBucket> = {
  '0-5': 'ZERO_TO_FIVE',
  '6-10': 'SIX_TO_TEN',
  '11+': 'ELEVEN_PLUS',
};

const BUCKET_TO_LABEL: Record<PredictionBucket, BucketLabel> = {
  ZERO_TO_FIVE: '0-5',
  SIX_TO_TEN: '6-10',
  ELEVEN_PLUS: '11+',
};

const BUCKET_ORDER: Record<PredictionBucket, number> = {
  ZERO_TO_FIVE: 0,
  SIX_TO_TEN: 1,
  ELEVEN_PLUS: 2,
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
    return 'ZERO_TO_FIVE';
  }
  if (overRuns <= 10) {
    return 'SIX_TO_TEN';
  }
  return 'ELEVEN_PLUS';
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

import { ObjectId, Collection } from 'mongodb';
import { BallDocument, MatchDocument, PredictionDocument } from '../routes/matches';

export type PredictionCollection = Collection<PredictionDocument>;

export type PredictionDb = {
  predictionCollection: PredictionCollection;
  session?: import('mongodb').ClientSession;
};

export async function scoreOverPredictions(
  db: PredictionDb,
  matchId: string,
  innings: number,
  over: number,
  overRuns: number,
): Promise<{ actualBucket: PredictionBucket; updatedCount: number }> {
  const actualBucket = determineRunsBucket(overRuns);
  let updatedCount = 0;

  const { predictionCollection, session } = db;

  for (const predictedBucket of [ 'ZERO_TO_FIVE', 'SIX_TO_TEN', 'ELEVEN_PLUS' ] as PredictionBucket[]) {
    const points = scorePredictionBucket(predictedBucket, actualBucket);
    const res = await predictionCollection.updateMany(
      {
        matchId,
        innings,
        over,
        bucket: predictedBucket,
        pointsAwarded: null,
      },
      {
        $set: { pointsAwarded: points },
      },
      { session },
    );
    updatedCount += res.modifiedCount;
  }

  return { actualBucket, updatedCount };
}

export async function getMatchLeaderboard(
  db: PredictionDb,
  matchId: string,
  limit: number = 20,
): Promise<LeaderboardEntry[]> {
  const { predictionCollection, session } = db;

  const rows = await predictionCollection
    .find(
      { matchId, pointsAwarded: { $ne: null } },
      { session }
    )
    .toArray();

  const totals = new Map<string, LeaderboardEntry>();

  for (const row of rows) {
    let entry = totals.get(row.userId);
    if (!entry) {
      entry = {
        userId: row.userId,
        name: 'anonymous',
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
