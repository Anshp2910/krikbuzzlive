export type UserRole = 'FAN' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthState {
  token: string;
  user: AuthUser;
}

export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';

export interface Ball {
  id: string;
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
  createdAt: string;
}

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

export interface MatchSummary {
  id: string;
  teamA: string;
  teamB: string;
  status: 'LIVE' | 'COMPLETED';
  currentInnings: number;
  currentSeq: number;
  oversLimit: number;
  scoreboard: Scoreboard;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName?: string;
  text: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  totalPoints: number;
  exactHits: number;
}

export interface InningsSummaryItem {
  innings: number;
  summary: string;
}

export type PredictionBucketLabel = '0-5' | '6-10' | '11+';

export type WsConnectionStatus = 'LIVE' | 'RECONNECTING' | 'OFFLINE' | 'CONNECTING';

export type WsEvent =
  | {
      type: 'ball';
      matchId: string;
      seq: number;
      ball: Ball;
      scoreboard: Scoreboard;
    }
  | {
      type: 'commentary_update';
      matchId: string;
      seq: number;
      commentary: string;
    }
  | {
      type: 'chat';
      matchId: string;
      message: ChatMessage;
    }
  | {
      type: 'leaderboard_update';
      matchId: string;
      leaderboard: LeaderboardEntry[];
    }
  | {
      type: 'innings_summary';
      matchId: string;
      innings: number;
      summary: string;
    }
  | {
      type: 'match_reset';
      matchId: string;
    };
