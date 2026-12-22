import { GoogleGenAI } from '@google/genai';
import { ObjectId } from 'mongodb';
import { ExtraType } from './scoreboard';
import { env } from '../config/env';
import { getDb } from '../db/mongodb';
import { calculateScoreboard, InningsScoreboard, ScoreboardBallInput } from './scoreboard';
import { ReplaySafeWsHub, wsHub as defaultWsHub } from './wsHub';
import { BallDocument, MatchDocument } from '../routes/matches';

export const GEMINI_MODEL = 'gemini-2.5-flash';

export const ASK_MATCH_SYSTEM_PROMPT =
  "You are Krikbuzz AI. Answer the user's question strictly using ONLY the provided MATCH_DATA JSON. NEVER invent, estimate, or extrapolate any number, player name, or stat. If the answer cannot be found in MATCH_DATA (e.g., weather, toss winner if missing, external history, player age), reply with: 'I don't have enough data in the current match record to answer that.' Keep answers concise (1-3 sentences).";

export const ASK_FALLBACK_ANSWER =
  "I don't have enough data in the current match record to answer that.";

export interface GenAiModelClient {
  generateContent: (params: {
    model: string;
    contents: string;
    config?: {
      systemInstruction?: string;
      temperature?: number;
      abortSignal?: AbortSignal;
    };
  }) => Promise<{ text?: string }>;
}

export interface AiServiceDb {
  matchCollection: import('mongodb').Collection<MatchDocument>;
  ballCollection: import('mongodb').Collection<BallDocument>;
}

export interface AiServiceDependencies {
  apiKey?: string;
  genAiModels?: GenAiModelClient;
  db?: AiServiceDb;
  hub?: Pick<
    ReplaySafeWsHub,
    'publishCommentaryUpdate' | 'publishInningsSummary'
  >;
  timeoutMs?: number;
}

export type BallCommentaryInput = ScoreboardBallInput & {
  id: string;
  matchId: string;
};

function isBallCommentaryInput(ball: unknown): ball is BallCommentaryInput {
  if (typeof ball !== 'object' || ball === null) return false;
  const b = ball as Record<string, unknown>;
  return (
    typeof b.id === 'string' &&
    typeof b.matchId === 'string' &&
    typeof b.seq === 'number' &&
    typeof b.innings === 'number' &&
    typeof b.over === 'number' &&
    typeof b.ballInOver === 'number' &&
    typeof b.runs === 'number' &&
    typeof b.extras === 'number' &&
    typeof b.extraType === 'string' &&
    typeof b.isLegal === 'boolean' &&
    typeof b.isWicket === 'boolean' &&
    (b.wicketType === null || typeof b.wicketType === 'string') &&
    typeof b.striker === 'string' &&
    typeof b.bowler === 'string'
  );
}

export function buildFallbackBallCommentary(ball: BallCommentaryInput): string {
  if (ball.isWicket) {
    return `${ball.bowler} to ${ball.striker}, OUT! Crucial breakthrough (${ball.wicketType ?? 'WICKET'})!`;
  }
  if (ball.extraType === ExtraType.WIDE) {
    return `${ball.bowler} strays down leg to ${ball.striker}, signaled wide (${ball.extras} extra).`;
  }
  if (ball.extraType === ExtraType.NO_BALL) {
    return `${ball.bowler} oversteps! No-ball called against ${ball.striker}, free hit incoming.`;
  }
  if (ball.extraType === ExtraType.BYE || ball.extraType === ExtraType.LEG_BYE) {
    const label = ball.extraType === ExtraType.BYE ? 'bye' : 'leg-bye';
    return `${ball.bowler} to ${ball.striker}, ${ball.extras} ${label} taken quickly.`;
  }
  if (ball.runs === 6) {
    return `${ball.bowler} to ${ball.striker}, SIX! Launched cleanly into the stands!`;
  }
  if (ball.runs === 4) {
    return `${ball.bowler} to ${ball.striker}, FOUR! Pierces the infield with authority!`;
  }
  if (ball.runs === 0) {
    return `${ball.bowler} to ${ball.striker}, dot ball—sharp delivery keeps the batter quiet.`;
  }
  return `${ball.bowler} to ${ball.striker}, ${ball.runs} run${ball.runs > 1 ? 's' : ''} worked into the gap.`;
}

export function buildFallbackInningsSummary(
  teamName: string,
  innings: number,
  stats: InningsScoreboard,
): string {
  const topBatters = Object.entries(stats.battingStats)
    .sort((a, b) => b[1].runs - a[1].runs)
    .slice(0, 2)
    .map(([name, s]) => `${name} (${s.runs} off ${s.balls})`)
    .join(' and ');

  const topBowler = Object.entries(stats.bowlingStats).sort(
    (a, b) => b[1].wickets - a[1].wickets || a[1].runsConceded - b[1].runsConceded,
  )[0];

  const bullet1 = `- ${teamName} finished Innings ${innings} at ${stats.runs}/${stats.wickets} in ${stats.overs} overs (RR: ${stats.runRate}).`;
  const bullet2 = topBatters
    ? `- Key batting contributions came from ${topBatters}.`
    : `- No batting milestones recorded in this innings.`;
  const bullet3 = topBowler
    ? `- ${topBowler[0]} led the bowling attack with ${topBowler[1].wickets} wicket(s) for ${topBowler[1].runsConceded} runs.`
    : `- Bowling unit completed the innings cleanly.`;

  return [bullet1, bullet2, bullet3].join('\n');
}

export class AiService {
  private readonly apiKey: string;
  private readonly db: AiServiceDb;
  private readonly hub: Pick<
    ReplaySafeWsHub,
    'publishCommentaryUpdate' | 'publishInningsSummary'
  >;
  private readonly timeoutMs: number;
  private modelsClient: GenAiModelClient | null;

  constructor(deps: AiServiceDependencies = {}) {
    this.apiKey = deps.apiKey ?? env.GEMINI_API_KEY;
    this.db = deps.db ?? {
      matchCollection: getDb().collection('matches'),
      ballCollection: getDb().collection('balls'),
    };
    this.hub = deps.hub ?? defaultWsHub;
    this.timeoutMs = deps.timeoutMs ?? 5000;
    this.modelsClient = deps.genAiModels ?? null;
  }

  private getModelsClient(): GenAiModelClient | null {
    if (this.modelsClient) {
      return this.modelsClient;
    }
    if (!this.apiKey) {
      return null;
    }
    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    this.modelsClient = ai.models;
    return this.modelsClient;
  }

  private async generateWithTimeout(params: {
    contents: string;
    systemInstruction: string;
    temperature: number;
  }): Promise<string | null> {
    const client = this.getModelsClient();
    if (!client) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await client.generateContent({
        model: GEMINI_MODEL,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          temperature: params.temperature,
          abortSignal: controller.signal,
        },
      });
      const text = response.text?.trim();
      return text && text.length > 0 ? text : null;
    } catch (error) {
      console.warn(
        '[ai] Gemini generation failed:',
        error instanceof Error ? error.message : String(error),
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async generateBallCommentary(ball: BallCommentaryInput): Promise<string> {
    const ballPayload = {
      striker: ball.striker,
      bowler: ball.bowler,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
    };

    const generated = await this.generateWithTimeout({
      systemInstruction:
        'You are a live cricket commentator. Write exactly ONE energetic, cricket-authentic commentary sentence using ONLY the provided BALL_JSON fields. Never invent player names, venues, or stats not in BALL_JSON.',
      contents: `BALL_JSON:\n${JSON.stringify(ballPayload)}`,
      temperature: 0.7,
    });

    return generated ?? buildFallbackBallCommentary(ball);
  }

  scheduleBallCommentary(ball: BallCommentaryInput): void {
    void this.runBallCommentaryUpdate(ball);
  }

  async runBallCommentaryUpdate(ball: BallCommentaryInput): Promise<string | null> {
    try {
      const commentary = await this.generateBallCommentary(ball);

      try {
        await this.db.ballCollection.updateOne(
          { _id: new ObjectId(ball.id) },
          { $set: { commentary } },
        );
      } catch (dbErr) {
        // Ball may have been cleared by a demo match reset while generation was in flight.
        console.warn(
          '[ai] skipping commentary DB update:',
          dbErr instanceof Error ? dbErr.message : String(dbErr),
        );
        return null;
      }

      await this.hub.publishCommentaryUpdate(ball.matchId, ball.seq, commentary);
      return commentary;
    } catch (error) {
      console.warn(
        '[ai] commentary update failed:',
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }
  }

  async askMatch(matchId: string, question: string): Promise<string | null> {
    const match = await this.db.matchCollection.findOne({ _id: new ObjectId(matchId) });
    if (!match) {
      return null;
    }

    const balls = await this.db.ballCollection
      .find({ matchId })
      .sort({ seq: 1 })
      .toArray();

    const scoreboard = calculateScoreboard(balls as unknown as ScoreboardBallInput[]);
    const currentStats = scoreboard.innings[match.currentInnings] ?? null;
    const recentBalls = (balls as BallDocument[]).slice(-12).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      over: b.over,
      ballInOver: b.ballInOver,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType,
      isLegal: b.isLegal,
      isWicket: b.isWicket,
      wicketType: b.wicketType,
      striker: b.striker,
      nonStriker: b.nonStriker,
      bowler: b.bowler,
      commentary: b.commentary,
    }));

    const matchData = {
      match: {
        id: match._id.toHexString(),
        teamA: match.teamA,
        teamB: match.teamB,
        status: match.status,
        currentInnings: match.currentInnings,
        oversLimit: match.oversLimit,
      },
      currentInningsSummary: currentStats
        ? {
            runs: currentStats.runs,
            wickets: currentStats.wickets,
            overs: currentStats.overs,
            runRate: currentStats.runRate,
            battingStats: currentStats.battingStats,
            bowlingStats: currentStats.bowlingStats,
          }
        : null,
      scoreboard,
      last12Balls: recentBalls,
    };

    const answer = await this.generateWithTimeout({
      systemInstruction: ASK_MATCH_SYSTEM_PROMPT,
      contents: `MATCH_DATA:\n${JSON.stringify(matchData)}\n\nQUESTION:\n${question}`,
      temperature: 0,
    });

    return answer ?? ASK_FALLBACK_ANSWER;
  }

  async generateInningsSummary(
    match: { id: string; teamA: string; teamB: string },
    innings: number,
    stats: InningsScoreboard,
  ): Promise<string> {
    const battingTeam = innings === 1 ? match.teamA : match.teamB;
    const bowlingTeam = innings === 1 ? match.teamB : match.teamA;

    const inningsPayload = {
      matchId: match.id,
      innings,
      battingTeam,
      bowlingTeam,
      runs: stats.runs,
      wickets: stats.wickets,
      overs: stats.overs,
      runRate: stats.runRate,
      battingStats: stats.battingStats,
      bowlingStats: stats.bowlingStats,
    };

    const summary = await this.generateWithTimeout({
      systemInstruction:
        'You are Krikbuzz AI. Produce exactly 3 concise bullet-point highlights summarizing this cricket innings using ONLY the provided INNINGS_DATA JSON. Never invent stats or player names.',
      contents: `INNINGS_DATA:\n${JSON.stringify(inningsPayload)}`,
      temperature: 0.3,
    });

    return summary ?? buildFallbackInningsSummary(battingTeam, innings, stats);
  }

  scheduleInningsSummary(
    match: { id: string; teamA: string; teamB: string },
    innings: number,
    stats: InningsScoreboard,
  ): void {
    void this.runInningsSummaryBroadcast(match, innings, stats);
  }

  async runInningsSummaryBroadcast(
    match: { id: string; teamA: string; teamB: string },
    innings: number,
    stats: InningsScoreboard,
  ): Promise<string | null> {
    try {
      const summary = await this.generateInningsSummary(match, innings, stats);
      await this.hub.publishInningsSummary(match.id, innings, summary);
      return summary;
    } catch (error) {
      console.warn(
        '[ai] innings summary broadcast failed:',
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }
  }
}

let aiServiceInstance: AiService | null = null;
export function getAiService(): AiService {
  if (!aiServiceInstance) {
    aiServiceInstance = new AiService();
  }
  return aiServiceInstance;
}
