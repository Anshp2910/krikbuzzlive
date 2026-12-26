import { ObjectId } from 'mongodb';
import { getDb, startSession } from '../db/mongodb';
import {
  calculateScoreboard,
  Scoreboard,
  ScoreboardBallInput,
  ExtraType,
  InningsScoreboard,
} from './scoreboard';
import {
  getMatchLeaderboard,
  LeaderboardEntry,
  scoreOverPredictions,
} from './predictions';
import { PredictionDocument } from '../routes/matches';
import { AiService, getAiService as getDefaultAiService } from './ai';
import { ReplaySafeWsHub, wsHub as defaultWsHub } from './wsHub';
import {
  MatchDocument,
  BallDocument,
} from '../routes/matches';

const TEAM_ROSTERS: Record<string, { batters: string[]; bowlers: string[] }> = {
  'Mumbai Mavericks': {
    batters: [
      'Rohit Sharma',
      'Ishan Kishan',
      'Suryakumar Yadav',
      'Tilak Varma',
      'Hardik Pandya',
      'Tim David',
      'Nehal Wadhera',
      'Gerald Coetzee',
      'Piyush Chawla',
      'Jasprit Bumrah',
      'Akash Madhwal',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Gerald Coetzee',
      'Hardik Pandya',
      'Piyush Chawla',
      'Akash Madhwal',
    ],
  },
  'Chennai Chargers': {
    batters: [
      'Ruturaj Gaikwad',
      'Devon Conway',
      'Ajinkya Rahane',
      'Shivam Dube',
      'Ravindra Jadeja',
      'MS Dhoni',
      'Moeen Ali',
      'Deepak Chahar',
      'Shardul Thakur',
      'Matheesha Pathirana',
      'Tushar Deshpande',
    ],
    bowlers: [
      'Deepak Chahar',
      'Tushar Deshpande',
      'Ravindra Jadeja',
      'Shardul Thakur',
      'Matheesha Pathirana',
    ],
  },
};

function getRoster(teamName: string): { batters: string[]; bowlers: string[] } {
  if (TEAM_ROSTERS[teamName]) {
    return TEAM_ROSTERS[teamName];
  }
  const short = teamName.split(' ')[0] || 'Team';
  return {
    batters: Array.from({ length: 11 }, (_, idx) => `${short} Batter ${idx + 1}`),
    bowlers: Array.from({ length: 5 }, (_, idx) => `${short} Bowler ${idx + 1}`),
  };
}

export interface BallOutcome {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  commentary?: string;
}

export interface SimulateBallOverride {
  runs?: number;
  extras?: number;
  extraType?: ExtraType;
  isLegal?: boolean;
  isWicket?: boolean;
  wicketType?: string | null;
  striker?: string;
  nonStriker?: string;
  bowler?: string;
  commentary?: string;
}

export interface SimulateStepResult {
  match: MatchDocument;
  ball: BallDocument;
  scoreboard: Scoreboard;
  reset: boolean;
  leaderboard?: LeaderboardEntry[];
  /** Present when the ball just closed an innings; used to schedule the summary broadcast. */
  endedInningsSummary?: { innings: number; stats: InningsScoreboard };
}

export class MatchNotFoundError extends Error {
  constructor(matchId: string) {
    super(`Match "${matchId}" not found`);
    this.name = 'MatchNotFoundError';
  }
}

export class MatchCompletedError extends Error {
  constructor(matchId: string) {
    super(`Match "${matchId}" is already completed`);
    this.name = 'MatchCompletedError';
  }
}

const WICKET_TYPES = ['CAUGHT', 'BOWLED', 'LBW', 'STUMPED', 'RUN_OUT'] as const;

export function generateRealisticOutcome(rng: () => number = Math.random): BallOutcome {
  const roll = rng();

  if (roll < 0.32) {
    return {
      runs: 0,
      extras: 0,
      extraType: 'NONE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.66) {
    return {
      runs: 1,
      extras: 0,
      extraType: 'NONE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.76) {
    return {
      runs: 2,
      extras: 0,
      extraType: 'NONE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.78) {
    return {
      runs: 3,
      extras: 0,
      extraType: 'NONE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.89) {
    return {
      runs: 4,
      extras: 0,
      extraType: 'NONE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.94) {
    return {
      runs: 6,
      extras: 0,
      extraType: 'NONE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.965) {
    return {
      runs: 0,
      extras: 1,
      extraType: 'WIDE',
      isLegal: false,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.978) {
    return {
      runs: rng() < 0.5 ? 1 : 0,
      extras: 1,
      extraType: 'NO_BALL',
      isLegal: false,
      isWicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.985) {
    return {
      runs: 0,
      extras: 1,
      extraType: rng() < 0.5 ? 'BYE' : 'LEG_BYE',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }

  const wicketType = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)];
  return {
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isLegal: true,
    isWicket: true,
    wicketType,
  };
}

function deriveCreaseState(
  inningsBalls: BallDocument[],
  battingBatters: string[],
  bowlingBowlers: string[],
): {
  striker: string;
  nonStriker: string;
  bowler: string;
  over: number;
  ballInOver: number;
} {
  let striker = battingBatters[0];
  let nonStriker = battingBatters[1];
  let nextBatterIdx = 2;
  let legalBalls = 0;

  for (const ball of inningsBalls) {
    if (ball.isLegal) {
      legalBalls += 1;
    }

    if (ball.isWicket) {
      if (nextBatterIdx < battingBatters.length) {
        striker = battingBatters[nextBatterIdx++];
      }
    } else {
      const crossedRuns =
        ball.runs +
        (ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE'
          ? ball.extras
          : 0);
      if (crossedRuns % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    if (ball.isLegal && legalBalls % 6 === 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const over = Math.floor(legalBalls / 6) + 1;
  const ballInOver = (legalBalls % 6) + 1;
  const bowler = bowlingBowlers[(over - 1) % bowlingBowlers.length];

  return { striker, nonStriker, bowler, over, ballInOver };
}

function toScoreboardBallInput(ball: BallDocument): ScoreboardBallInput {
  return {
    seq: ball.seq,
    innings: ball.innings,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    striker: ball.striker,
    bowler: ball.bowler,
  };
}

export interface SimulatorDependencies {
  db?: ReturnType<typeof getDb>;
  hub?: Pick<
    ReplaySafeWsHub,
    'publishBall' | 'publishMatchReset' | 'publishLeaderboardUpdate'
  >;
  ai?: Pick<AiService, 'scheduleBallCommentary' | 'scheduleInningsSummary'>;
  rng?: () => number;
}

export async function simulateNextBall(
  matchId: string,
  override?: SimulateBallOverride,
  deps: SimulatorDependencies = {},
): Promise<SimulateStepResult> {
  const db = deps.db ?? getDb();
  const hub = deps.hub ?? defaultWsHub;
  const ai = deps.ai ?? (deps.db ? undefined : getDefaultAiService());
  const rng = deps.rng ?? Math.random;

  // Use a MongoDB session for transaction-like atomicity
  let txResult: SimulateStepResult | undefined;
  const session = await startSession();
  try {
    await session.startTransaction();

    try {
      const matchColl = db.collection<MatchDocument>('matches');
      const ballColl = db.collection<BallDocument>('balls');
      const predictionColl = db.collection<PredictionDocument>('predictions');

      const match = await matchColl.findOne(
        { slug: matchId },
        { session },
      );
      if (!match) {
        throw new MatchNotFoundError(matchId);
      }

      if (match.status === 'COMPLETED' && matchId !== 'demo') {
        throw new MatchCompletedError(matchId);
      }

      let existingBalls: BallDocument[] = await ballColl
        .find({ matchId })
        .sort({ seq: 1 })
        .toArray();

      let scoreboard = calculateScoreboard(existingBalls.map(toScoreboardBallInput));
      let targetInnings = match.currentInnings;
      let currentSeq = match.currentSeq;
      let didReset = false;

      const currentInningStats = scoreboard.innings[targetInnings];
      const maxLegalBalls = match.oversLimit * 6;
      const isInningsComplete =
        Boolean(currentInningStats) &&
        (currentInningStats.legalBalls >= maxLegalBalls ||
          currentInningStats.wickets >= 10 ||
          (targetInnings === 2 &&
            Boolean(scoreboard.innings[1]) &&
            currentInningStats.runs > scoreboard.innings[1].runs));

      if (isInningsComplete) {
        if (targetInnings === 1) {
          targetInnings = 2;
        } else if (matchId === 'demo') {
          await ballColl.deleteMany({ matchId }, { session });
          await predictionColl.deleteMany({ matchId }, { session });
          existingBalls = [];
          scoreboard = calculateScoreboard([]);
          targetInnings = 1;
          currentSeq = 0;
          didReset = true;
        } else {
          await matchColl.updateOne(
            { slug: matchId },
            { $set: { status: 'COMPLETED' } },
            { session },
          );
          throw new MatchCompletedError(matchId);
        }
      }

      const inningsBalls = existingBalls.filter((b) => b.innings === targetInnings);
      const battingTeam = targetInnings === 1 ? match.teamA : match.teamB;
      const bowlingTeam = targetInnings === 1 ? match.teamB : match.teamA;
      const battingRoster = getRoster(battingTeam);
      const bowlingRoster = getRoster(bowlingTeam);

      const crease = deriveCreaseState(
        inningsBalls,
        battingRoster.batters,
        bowlingRoster.bowlers,
      );

      const baseOutcome = generateRealisticOutcome(rng);
      const extraType = override?.extraType ?? baseOutcome.extraType;
      const isLegal =
        override?.isLegal ??
        (extraType !== 'WIDE' && extraType !== 'NO_BALL');
      const isWicket = override?.isWicket ?? baseOutcome.isWicket;
      const outcome: BallOutcome = {
        runs: override?.runs ?? baseOutcome.runs,
        extras: override?.extras ?? baseOutcome.extras,
        extraType,
        isLegal,
        isWicket,
        wicketType: isWicket
          ? (override?.wicketType ?? baseOutcome.wicketType ?? 'CAUGHT')
          : null,
        commentary: override?.commentary,
      };

      const striker = override?.striker ?? crease.striker;
      const nonStriker = override?.nonStriker ?? crease.nonStriker;
      const bowler = override?.bowler ?? crease.bowler;
      // Broadcast immediately with commentary: null when not explicitly overridden;
      // AI commentary runs asynchronously after commit & broadcast (M6a).
      const commentary = override?.commentary ?? null;

      const nextSeq = currentSeq + 1;

      const updatedMatch = await matchColl.findOneAndUpdate(
        { slug: matchId },
        {
          $set: {
            currentSeq: nextSeq,
            currentInnings: targetInnings,
            status: 'LIVE',
          },
        },
        { session, returnDocument: 'after' },
      );

      if (!updatedMatch) {
        throw new Error(`Failed to update match ${matchId}`);
      }

      const createdBallDoc = {
        _id: new ObjectId(),
        matchId,
        seq: nextSeq,
        innings: targetInnings,
        over: crease.over,
        ballInOver: crease.ballInOver,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        striker,
        nonStriker,
        bowler,
        commentary,
        createdAt: new Date(),
      };
      const createdBall = createdBallDoc as BallDocument;

      await ballColl.insertOne(createdBall, { session });

      const nextScoreboard = calculateScoreboard([
        ...existingBalls.map(toScoreboardBallInput),
        toScoreboardBallInput(createdBall as BallDocument),
      ]);

      let leaderboard: LeaderboardEntry[] | undefined;
      const overBalls = [
        ...inningsBalls.filter((b) => b.over === crease.over),
        createdBall,
      ];
      const overLegalBalls = overBalls.filter((b) => b.isLegal).length;

      if (
        createdBall.isLegal &&
        overLegalBalls > 0 &&
        overLegalBalls % 6 === 0
      ) {
        const overTotalRuns = overBalls.reduce(
          (sum, b) => sum + b.runs + b.extras,
          0,
        );
        await scoreOverPredictions(
          { predictionCollection: predictionColl, session },
          matchId,
          targetInnings,
          crease.over,
          overTotalRuns,
        );
        leaderboard = await getMatchLeaderboard(
          { predictionCollection: predictionColl, session },
          matchId,
        );
      }

      const postInningsStats = nextScoreboard.innings[targetInnings];
      const inningsJustEnded =
        Boolean(postInningsStats) &&
        (postInningsStats.legalBalls >= maxLegalBalls ||
          postInningsStats.wickets >= 10 ||
          (targetInnings === 2 &&
            Boolean(nextScoreboard.innings[1]) &&
            postInningsStats.runs > nextScoreboard.innings[1].runs));

      await session.commitTransaction();

      txResult = {
        match: updatedMatch as MatchDocument,
        ball: createdBall as BallDocument,
        scoreboard: nextScoreboard,
        reset: didReset,
        leaderboard,
        endedInningsSummary:
          inningsJustEnded && postInningsStats
            ? { innings: targetInnings, stats: postInningsStats }
            : undefined,
      };
    } catch (error) {
      await session.abortTransaction();
      throw error;
    }
  } finally {
    await session.endSession();
  }

  if (!txResult) {
    throw new Error(`Simulation for ${matchId} produced no result`);
  }

  // Broadcast only AFTER the transaction has committed and the session is
  // closed, so clients can never observe a ball that was later aborted.
  if (txResult.reset) {
    await hub.publishMatchReset(matchId);
  }
  await hub.publishBall(matchId, txResult.ball, txResult.scoreboard);
  if (txResult.leaderboard) {
    await hub.publishLeaderboardUpdate(matchId, txResult.leaderboard);
  }
  if (ai) {
    if (txResult.ball.commentary === null) {
      ai.scheduleBallCommentary(txResult.ball);
    }
    if (txResult.endedInningsSummary) {
      ai.scheduleInningsSummary(
        { id: matchId, teamA: txResult.match.teamA, teamB: txResult.match.teamB },
        txResult.endedInningsSummary.innings,
        txResult.endedInningsSummary.stats,
      );
    }
  }

  return {
    match: txResult.match,
    ball: txResult.ball,
    scoreboard: txResult.scoreboard,
    reset: txResult.reset,
    leaderboard: txResult.leaderboard,
  };
}

// ... rest of simulator code remains similar but uses MongoDB
// For now, just export the core function

export class BallSimulator {
  private timer: NodeJS.Timeout | null = null;
  private inFlight = false;

  constructor(
    private readonly matchId: string = 'demo',
    private readonly intervalMs: number = 3000,
    private readonly deps: SimulatorDependencies = {},
  ) {}

  start(): void {
    if (this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<SimulateStepResult | null> {
    if (this.inFlight) {
      return null;
    }
    this.inFlight = true;
    try {
      return await simulateNextBall(this.matchId, undefined, this.deps);
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Can\'t reach database server') ||
          error.message.includes('database system is starting up') ||
          error.message.includes('recovering')) &&
        !this.deps.db
      ) {
        // Keep background simulator noise quiet only when the real app has no
        // database wiring yet. Once the app bootstraps with `db`, log real DB
        // problems through the normal error path.
      } else if (error instanceof MatchNotFoundError) {
        console.warn(`[simulator] ${error.message}; waiting for seed.`);
      } else {
        const isTransientError =
          error instanceof Error &&
          (error.message.includes('WriteConflict') ||
            error.message.includes('TransientTransactionError'));

        if (isTransientError) {
          console.warn(
            '[simulator] transient error on tick (will retry):',
            error.message,
          );
          return null;
        }
        console.error('[simulator] tick failed:', error);
      }
      return null;
    } finally {
      this.inFlight = false;
    }
  }
}

export const demoSimulator = new BallSimulator('demo', 3000);
