import { Server as HttpServer } from 'http';
import { Ball, PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import { WebSocket, WebSocketServer } from 'ws';
import { prisma as defaultPrisma } from '../lib/prisma';
import { redisPub as defaultRedisPub, redisSub as defaultRedisSub } from '../lib/redis';
import { calculateScoreboard, Scoreboard } from './scoreboard';
import { LeaderboardEntry } from './predictions';

const CHANNEL_PREFIX = 'krikbuzz:match:';
const CHANNEL_SUFFIX = ':events';
const CHANNEL_PATTERN = `${CHANNEL_PREFIX}*${CHANNEL_SUFFIX}`;

export interface BallBroadcastEvent {
  type: 'ball';
  matchId: string;
  seq: number;
  ball: Ball;
  scoreboard: Scoreboard;
}

export interface ChatBroadcastEvent {
  type: 'chat';
  matchId: string;
  message: {
    id: string;
    matchId: string;
    userId: string;
    userName?: string;
    text: string;
    createdAt: string;
  };
}

export interface MatchResetBroadcastEvent {
  type: 'match_reset';
  matchId: string;
}

export interface LeaderboardBroadcastEvent {
  type: 'leaderboard_update';
  matchId: string;
  leaderboard: LeaderboardEntry[];
}

export interface CommentaryUpdateBroadcastEvent {
  type: 'commentary_update';
  matchId: string;
  seq: number;
  commentary: string;
}

export interface InningsSummaryBroadcastEvent {
  type: 'innings_summary';
  matchId: string;
  innings: number;
  summary: string;
}

export type HubEvent =
  | BallBroadcastEvent
  | ChatBroadcastEvent
  | MatchResetBroadcastEvent
  | LeaderboardBroadcastEvent
  | CommentaryUpdateBroadcastEvent
  | InningsSummaryBroadcastEvent;

interface BufferedMessage {
  event: HubEvent;
  serialized: string;
}

interface ClientState {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  replaying: boolean;
  lastSentSeq: number;
  buffer: BufferedMessage[];
}

export type WsHubDb = {
  ball: Pick<PrismaClient['ball'], 'findMany'>;
};

export interface WsHubDependencies {
  db?: WsHubDb;
  pub?: Pick<Redis, 'status' | 'publish'>;
  sub?: Pick<Redis, 'status' | 'psubscribe' | 'on' | 'off'>;
}

export function matchEventsChannel(matchId: string): string {
  return `${CHANNEL_PREFIX}${matchId}${CHANNEL_SUFFIX}`;
}

export class ReplaySafeWsHub {
  private wss: WebSocketServer | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private clientsByMatch = new Map<string, Set<ClientState>>();
  private readonly db: WsHubDb;
  private readonly pub: Pick<Redis, 'status' | 'publish'>;
  private readonly sub: Pick<Redis, 'status' | 'psubscribe' | 'on' | 'off'>;
  private subInitialized = false;

  private readonly handlePMessage = (
    _pattern: string,
    _channel: string,
    rawMessage: string,
  ) => {
    try {
      const event = JSON.parse(rawMessage) as HubEvent;
      this.dispatchToLocalClients(event, rawMessage);
    } catch (error) {
      console.error('[wsHub] failed to parse pub/sub payload:', error);
    }
  };

  constructor(deps: WsHubDependencies = {}) {
    this.db = deps.db ?? defaultPrisma;
    this.pub = deps.pub ?? defaultRedisPub;
    this.sub = deps.sub ?? defaultRedisSub;
  }

  attach(server: HttpServer): WebSocketServer {
    if (this.wss) {
      return this.wss;
    }

    const wss = new WebSocketServer({ server, path: '/ws' });
    this.wss = wss;

    wss.on('connection', (ws, req) => {
      // Allow all WebSocket connections - Railway/Render handle TLS termination
      // Origin checking is handled by the Express CORS middleware
      void this.handleConnection(ws, req.url ?? '/ws');
    });

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            client.ws.terminate();
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 30_000);

    wss.on('close', () => {
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
    });

    return wss;
  }

  async initPubSub(): Promise<void> {
    if (this.subInitialized) {
      return;
    }
    this.sub.on('pmessage', this.handlePMessage);
    this.subInitialized = true;

    if (this.sub.status === 'ready' || this.sub.status === 'connect') {
      await this.sub.psubscribe(CHANNEL_PATTERN);
    } else {
      this.sub.on('ready', () => {
        void this.sub.psubscribe(CHANNEL_PATTERN).catch((err) => {
          console.warn('[wsHub] psubscribe failed:', err);
        });
      });
    }
  }

  async publishBall(
    matchId: string,
    ball: Ball,
    scoreboard: Scoreboard,
  ): Promise<void> {
    const event: BallBroadcastEvent = {
      type: 'ball',
      matchId,
      seq: ball.seq,
      ball,
      scoreboard,
    };
    await this.publishEvent(event);
  }

  async publishChat(
    matchId: string,
    message: ChatBroadcastEvent['message'],
  ): Promise<void> {
    const event: ChatBroadcastEvent = {
      type: 'chat',
      matchId,
      message,
    };
    await this.publishEvent(event);
  }

  async publishMatchReset(matchId: string): Promise<void> {
    const event: MatchResetBroadcastEvent = {
      type: 'match_reset',
      matchId,
    };
    await this.publishEvent(event);
  }

  async publishLeaderboardUpdate(
    matchId: string,
    leaderboard: LeaderboardEntry[],
  ): Promise<void> {
    const event: LeaderboardBroadcastEvent = {
      type: 'leaderboard_update',
      matchId,
      leaderboard,
    };
    await this.publishEvent(event);
  }

  async publishCommentaryUpdate(
    matchId: string,
    seq: number,
    commentary: string,
  ): Promise<void> {
    const event: CommentaryUpdateBroadcastEvent = {
      type: 'commentary_update',
      matchId,
      seq,
      commentary,
    };
    await this.publishEvent(event);
  }

  async publishInningsSummary(
    matchId: string,
    innings: number,
    summary: string,
  ): Promise<void> {
    const event: InningsSummaryBroadcastEvent = {
      type: 'innings_summary',
      matchId,
      innings,
      summary,
    };
    await this.publishEvent(event);
  }

  async publishEvent(event: HubEvent): Promise<void> {
    const serialized = JSON.stringify(event);
    const channel = matchEventsChannel(event.matchId);

    if (this.pub.status === 'ready' && this.sub.status === 'ready') {
      await this.pub.publish(channel, serialized);
      return;
    }

    // Fallback when Redis is not connected (e.g., isolated tests or degraded local startup).
    this.dispatchToLocalClients(event, serialized);
  }

  dispatchToLocalClients(event: HubEvent, preSerialized?: string): void {
    const clients = this.clientsByMatch.get(event.matchId);
    if (!clients || clients.size === 0) {
      return;
    }

    const serialized = preSerialized ?? JSON.stringify(event);

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        continue;
      }

      if (client.replaying) {
        client.buffer.push({ event, serialized });
        continue;
      }

      this.sendEventToLiveClient(client, event, serialized);
    }
  }

  private sendEventToLiveClient(
    client: ClientState,
    event: HubEvent,
    serialized: string,
  ): void {
    if (client.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (event.type === 'match_reset') {
      client.lastSentSeq = 0;
      client.ws.send(serialized);
      return;
    }

    if (event.type === 'ball') {
      if (event.seq <= client.lastSentSeq) {
        return;
      }
      client.lastSentSeq = event.seq;
      client.ws.send(serialized);
      return;
    }

    client.ws.send(serialized);
  }

  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    const url = new URL(rawUrl, 'http://localhost');
    const matchId = url.searchParams.get('matchId')?.trim() || 'demo';
    const rawSince = url.searchParams.get('since');
    const parsedSince = rawSince ? Number.parseInt(rawSince, 10) : 0;
    let since = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    const client: ClientState = {
      ws,
      matchId,
      isAlive: true,
      replaying: true,
      lastSentSeq: since,
      buffer: [],
    };

    let matchClients = this.clientsByMatch.get(matchId);
    if (!matchClients) {
      matchClients = new Set();
      this.clientsByMatch.set(matchId, matchClients);
    }
    matchClients.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    try {
      const allBalls = await this.db.ball.findMany({
        where: { matchId },
        orderBy: { seq: 'asc' },
      });

      if (ws.readyState !== WebSocket.OPEN) {
        return;
      }

      const latestDbSeq =
        allBalls.length > 0 ? allBalls[allBalls.length - 1].seq : 0;

      // If the demo match looped and reset while the client was offline, notify it and replay from 0.
      if (since > latestDbSeq && latestDbSeq > 0) {
        const resetPayload: MatchResetBroadcastEvent = {
          type: 'match_reset',
          matchId,
        };
        ws.send(JSON.stringify(resetPayload));
        since = 0;
        client.lastSentSeq = 0;
      }

      const prefixBalls: Ball[] = [];
      for (const ball of allBalls) {
        prefixBalls.push(ball);
        if (ball.seq > since) {
          const scoreboard = calculateScoreboard(prefixBalls);
          const payload: BallBroadcastEvent = {
            type: 'ball',
            matchId,
            seq: ball.seq,
            ball,
            scoreboard,
          };
          ws.send(JSON.stringify(payload));
          client.lastSentSeq = ball.seq;
        }
      }

      // Flush buffered live events in arrival order without duplicating seqs.
      while (client.buffer.length > 0 && ws.readyState === WebSocket.OPEN) {
        const buffered = client.buffer.shift()!;
        this.sendEventToLiveClient(client, buffered.event, buffered.serialized);
      }

      client.replaying = false;
    } catch (error) {
      console.error('[wsHub] replay failed:', error);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Failed to replay match stream');
      }
    }
  }

  private removeClient(client: ClientState): void {
    const clients = this.clientsByMatch.get(client.matchId);
    if (!clients) {
      return;
    }
    clients.delete(client);
    if (clients.size === 0) {
      this.clientsByMatch.delete(client.matchId);
    }
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.subInitialized) {
      this.sub.off('pmessage', this.handlePMessage);
      this.subInitialized = false;
    }
    if (this.wss) {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          client.ws.terminate();
        }
      }
      this.clientsByMatch.clear();
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }
  }
}

export const wsHub = new ReplaySafeWsHub();
