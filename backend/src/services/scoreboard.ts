export const ExtraType = {
  NONE: 'NONE' as const,
  WIDE: 'WIDE' as const,
  NO_BALL: 'NO_BALL' as const,
  BYE: 'BYE' as const,
  LEG_BYE: 'LEG_BYE' as const,
} as const;

export type ExtraTypeValue = typeof ExtraType[keyof typeof ExtraType];

export type ExtraType = ExtraTypeValue;

export type ScoreboardBallInput = {
  seq: number;
  innings: number;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  striker: string;
  bowler: string;
};

export interface BattingStat {
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

export interface BowlingStat {
  runsConceded: number;
  wickets: number;
  legalBalls: number;
}

export interface InningsScoreboard {
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  battingStats: Record<string, BattingStat>;
  bowlingStats: Record<string, BowlingStat>;
}

export interface Scoreboard {
  currentInnings: number;
  innings: Record<number, InningsScoreboard>;
}

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) {
    return 0;
  }
  const oversDecimal = legalBalls / 6;
  return Number((runs / oversDecimal).toFixed(2));
}

function createEmptyInnings(innings: number): InningsScoreboard {
  return {
    innings,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    battingStats: {},
    bowlingStats: {},
  };
}

export function calculateScoreboard(balls: ScoreboardBallInput[]): Scoreboard {
  const sortedBalls = [...balls].sort((a, b) => a.seq - b.seq);
  const inningsMap: Record<number, InningsScoreboard> = {};
  let currentInnings = 1;

  for (const ball of sortedBalls) {
    if (!inningsMap[ball.innings]) {
      inningsMap[ball.innings] = createEmptyInnings(ball.innings);
    }
    if (ball.innings > currentInnings) {
      currentInnings = ball.innings;
    }

    const inningStats = inningsMap[ball.innings];
    const totalBallRuns = ball.runs + ball.extras;

    inningStats.runs += totalBallRuns;
    if (ball.isWicket) {
      inningStats.wickets += 1;
    }
    if (ball.isLegal) {
      inningStats.legalBalls += 1;
    }

    // Batter stats: wides are not counted as balls faced by the striker.
    if (!inningStats.battingStats[ball.striker]) {
      inningStats.battingStats[ball.striker] = {
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
      };
    }
    const batter = inningStats.battingStats[ball.striker];
    batter.runs += ball.runs;
    if (ball.extraType !== ExtraType.WIDE) {
      batter.balls += 1;
    }
    if (ball.runs === 4) {
      batter.fours += 1;
    } else if (ball.runs === 6) {
      batter.sixes += 1;
    }

    // Bowler stats: byes and leg-byes are not charged as runs conceded by the bowler.
    if (!inningStats.bowlingStats[ball.bowler]) {
      inningStats.bowlingStats[ball.bowler] = {
        runsConceded: 0,
        wickets: 0,
        legalBalls: 0,
      };
    }
    const bowler = inningStats.bowlingStats[ball.bowler];
    const bowlerExtras =
      ball.extraType === ExtraType.BYE || ball.extraType === ExtraType.LEG_BYE
        ? 0
        : ball.extras;
    bowler.runsConceded += ball.runs + bowlerExtras;
    if (ball.isWicket && ball.wicketType !== 'RUN_OUT') {
      bowler.wickets += 1;
    }
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
  }

  for (const inningStats of Object.values(inningsMap)) {
    inningStats.overs = formatOvers(inningStats.legalBalls);
    inningStats.runRate = computeRunRate(inningStats.runs, inningStats.legalBalls);
  }

  return {
    currentInnings,
    innings: inningsMap,
  };
}
