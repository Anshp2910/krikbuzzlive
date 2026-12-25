import { ObjectId } from 'mongodb';
import { ExtraType } from './scoreboard';
import { env } from '../config/env';
import { getDb } from '../db/mongodb';
import { calculateScoreboard } from './scoreboard';
import { wsHub as defaultWsHub } from './wsHub';

// NVIDIA API configuration
const NVIDIA_API_BASE = 'https://api.nvcf.nvidia.com/v1';
const NVIDIA_MODEL = 'nvidia/nemotron-3.5-sweepstar';

// Ball fields needed to generate + persist commentary (matches BallDocument shape).
export type BallCommentaryInput = {
  _id: ObjectId | string;
  matchId: string;
  seq: number;
  striker: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
};

// Innings stats accepted by the summary generator.
type InningsSummaryStats = {
  battingStats: Record<string, BattingStat>;
  bowlingStats: Record<string, BowlingStat>;
  runs: number;
  wickets: number;
  overs: string | number;
  runRate: number;
};

// Fallback ball commentary
function buildFallbackBallCommentary(ball: {
  striker: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
}): string {
  if (ball.isWicket) {
    return `${ball.bowler} to ${ball.striker}, OUT! Crucial breakthrough (${ball.wicketType ?? 'WICKET'})!`;
  }
  if (ball.extraType === 'WIDE') {
    return `${ball.bowler} strays down leg to ${ball.striker}, signaled wide (${ball.extras} extra).`;
  }
  if (ball.extraType === 'NO_BALL') {
    return `${ball.bowler} oversteps! No-ball called against ${ball.striker}, free hit incoming.`;
  }
  if (ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE') {
    const label = ball.extraType === 'BYE' ? 'bye' : 'leg-bye';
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

// Fallback innings summary
interface BattingStat {
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

interface BowlingStat {
  runsConceded: number;
  wickets: number;
  legalBalls: number;
}

interface InningsSummaryStats {
  battingStats: Record<string, BattingStat>;
  bowlingStats: Record<string, BowlingStat>;
  runs: number;
  wickets: number;
  overs: string | number;
  runRate: number;
}

function buildFallbackInningsSummary(
  teamName: string,
  innings: number,
  stats: InningsSummaryStats
): string {
  const topBatters = Object.entries(stats.battingStats)
    .sort((a: [string, BattingStat], b: [string, BattingStat]) => b[1].runs - a[1].runs)
    .slice(0, 2)
    .map(([name]) => `${name} (${stats.battingStats[name].runs} off ${stats.battingStats[name].balls})`)
    .join(' and ');

  const topBowler = Object.entries(stats.bowlingStats).sort(
    (a: [string, BowlingStat], b: [string, BowlingStat]) =>
      b[1].runsConceded - a[1].runsConceded || a[1].legalBalls - b[1].legalBalls,
  )[0];

  const bullet1 = `- ${teamName} finished Innings ${innings} at ${stats.runs}/${stats.wickets} in ${stats.overs} overs (RR: ${stats.runRate}).`;
  const bullet2 = topBatters
    ? `- Key batting contributions came from ${topBatters}.`
    : `- No batting milestones recorded in this innings.`;
  const bullet3 = topBowler
    ? `- ${topBowler[0]} led the bowling attack with ${topBowler[1]} wicket(s) for ${stats.bowlingStats[topBowler[0]].runsConceded} runs.`
    : `- Bowling unit completed the innings cleanly.`;

  return [bullet1, bullet2, bullet3].join('\n');
}

// NVIDIA API client
async function nvidiaGenerateContent(systemInstruction: string, userPrompt: string, temperature: number = 0.7): Promise<string | null> {
  try {
    const response = await fetch(`${NVIDIA_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.NVIDIA_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: NVIDIA_MODEL,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        temperature,
        max_tokens: 1024,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(
        '[ai] NVIDIA API error:',
        response.status,
        errorText.slice(0, 300),
      );
      return null;
    }

    let data: any;
    try {
      data = await response.json();
    } catch (parseErr) {
      console.warn('[ai] NVIDIA response parse error:', parseErr);
      return null;
    }

    const answer =
      data?.choices?.[0]?.message?.content ||
      data?.choices?.[0]?.text ||
      data?.content?.[0]?.text ||
      '';
    if (!answer) {
      console.warn('[ai] NVIDIA response contained no answer (status:', response.status + ')');
    }
    return answer;
  } catch (error) {
    console.warn('[ai] NVIDIA generation error:', error);
    return null;
  }
}

// AI Service class - NVIDIA only
export class AiService {
  private readonly db: {
    matchCollection: import('mongodb').Collection<any>;
    ballCollection: import('mongodb').Collection<any>;
  };
  private readonly hub: {
    publishCommentaryUpdate: (matchId: string, seq: number, commentary: string) => void;
    publishInningsSummary: (matchId: string, innings: number, summary: string) => void;
  };
  private readonly timeoutMs: number;
  private currentProvider = 'nvidia' as const;
  private modelsClient: any | null;

  constructor() {
    // Validate NVIDIA key is configured
    if (!env.NVIDIA_API_KEY || env.NVIDIA_API_KEY.length < 20) {
      console.warn('[ai] NVIDIA API key not configured properly');
    }
    this.db = {
      matchCollection: getDb().collection('matches'),
      ballCollection: getDb().collection('balls'),
    };
    this.hub = defaultWsHub;
    this.timeoutMs = 5000;
    this.modelsClient = null;
  }

  // Generate ball commentary
  async generateBallCommentary(ball: {
    striker: string;
    bowler: string;
    runs: number;
    extras: number;
    extraType: ExtraType;
    isWicket: boolean;
    wicketType: string | null;
  }): Promise<string> {
    const ballPayload = {
      striker: ball.striker,
      bowler: ball.bowler,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
    };

    const generated = await nvidiaGenerateContent(
      'You are a live cricket commentator. Write exactly ONE energetic, cricket-authentic commentary sentence using ONLY the provided BALL_JSON fields. Never invent player names, venues, or stats not in BALL_JSON.',
      `Here is the ball data: ${JSON.stringify(ballPayload)}`,
      0.7,
    );

    return generated ?? buildFallbackBallCommentary(ball);
  }

  scheduleBallCommentary(ball: BallCommentaryInput): void {
    void this.runBallCommentaryUpdate(ball);
  }

  // Run ball commentary update
  async runBallCommentaryUpdate(ball: BallCommentaryInput): Promise<string | null> {
    try {
      const commentary = await this.generateBallCommentary(ball);

      try {
        await this.db.ballCollection.updateOne(
          { _id: new ObjectId(ball._id) },
          { $set: { commentary } },
        );
      } catch (dbErr) {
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

  // Ask match question
  async askMatch(matchId: string, question: string): Promise<string | null> {
    // Try lookup by slug first (e.g. "demo"), then by ObjectId hex.
    let match = await this.db.matchCollection.findOne({ slug: matchId });
    if (!match) {
      if (/^[0-9a-fA-F]{24}$/.test(matchId)) {
        match = await this.db.matchCollection.findOne({ _id: new ObjectId(matchId) });
      }
    }
    if (!match) {
      return null;
    }

    const balls = await this.db.ballCollection
      .find({ matchId })
      .sort({ seq: 1 })
      .toArray();

    const scoreboard = calculateScoreboard(balls);
    const currentStats = scoreboard.innings[match.currentInnings] ?? null;
    const recentBalls = (balls).slice(-12).map((b) => ({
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

    const systemPrompt = "You are Krikbuzz AI. Answer using ONLY the provided MATCH_DATA JSON. If the answer cannot be found in MATCH_DATA, reply with: I do not have enough data in the current match record to answer that. Keep answers concise.";

    const userPrompt = `MATCH_DATA:\n${JSON.stringify(matchData)}\n\nQUESTION:\n${question}`;

    let answer: string | null = null;
    try {
      answer = await nvidiaGenerateContent(systemPrompt, userPrompt, 0);
    } catch (callError) {
      console.error('[ai] askMatch NVIDIA call failed:', callError);
      answer = null;
    }

    if (!answer) {
      console.warn('[ai] askMatch returning fallback for question:', question.slice(0, 100));
      answer = "I don't have enough data in the current match record to answer that.";
    }

    return answer;
  }

// Generate innings summary
async generateInningsSummary(
  match: { id: string; teamA: string; teamB: string; currentInnings?: number },
  innings: number,
  stats: InningsSummaryStats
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

    const summary = await nvidiaGenerateContent(
      'You are Krikbuzz AI. Produce exactly 3 concise bullet-point highlights summarizing this cricket innings using ONLY the provided INNINGS_DATA JSON. Never invent stats or player names.',
      `INNINGS_DATA:\n${JSON.stringify(inningsPayload)}`,
      0.3,
    );

    return summary ?? buildFallbackInningsSummary(battingTeam, innings, {
      battingStats: {}, bowlingStats: {}, runs: stats.runs, wickets: stats.wickets, overs: stats.overs, runRate: stats.runRate,
    });
  }

  scheduleInningsSummary(
    match: { id: string; teamA: string; teamB: string },
    innings: number,
    stats: InningsSummaryStats,
  ): void {
    void this.runInningsSummaryBroadcast(match, innings, stats);
  }

  // Run innings summary broadcast
  async runInningsSummaryBroadcast(
    match: { id: string; teamA: string; teamB: string },
    innings: number,
    stats: InningsSummaryStats,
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

// Singleton instance
let aiServiceInstance: AiService | null = null;

export function getAiService(): AiService {
  if (!aiServiceInstance) {
    aiServiceInstance = new AiService();
  }
  return aiServiceInstance;
}

// System prompts
export const ASK_MATCH_SYSTEM_PROMPT =
  "You are Krikbuzz AI. Answer the user's question strictly using ONLY the provided MATCH_DATA JSON. NEVER invent, estimate, or extrapolate any number, player name, or stat. If the answer cannot be found in MATCH_DATA (e.g., weather, toss winner if missing, external history, player age), reply with: 'I don't have enough data in the current match record to answer that.' Keep answers concise (1-3 sentences).";

export const ASK_FALLBACK_ANSWER =
  "I don't have enough data in the current match record to answer that.";
