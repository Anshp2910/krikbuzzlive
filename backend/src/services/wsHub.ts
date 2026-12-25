import { Server as HttpServer, IncomingMessage } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { getDb } from '../db/mongodb';
import { redisPub, redisSub } from '../lib/redis';
import { calculateScoreboard, Scoreboard, ScoreboardBallInput } from './scoreboard';
import { LeaderboardEntry } from './predictions';
import { BallDocument } from '../routes/matches';
const CHANNEL_PREFIX = 'krikbuzz:match:';
const CHANNEL_SUFFIX = ':events';
const CHANNEL_PATTERN = `${CHANNEL_PREFIX}*${CHANNEL_SUFFIX}`;

/** Identifies this process so pub/sub messages we published are not re-dispatched. */
const INSTANCE_ID = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface PubSubEnvelope {
  instanceId: string;
  event: HubEvent;
}

// Guard against connection floods from a single client/IP.
const MAX_CONNECTIONS_PER_IP = 20;

export interface BallBroadcastEvent {
  type: 'ball';
  matchId: string;
  seq: number;
  ball: BallDocument;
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

function sanitizeBallForScoreboard(ball: BallDocument): ScoreboardBallInput {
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

interface ClientState {
  ws: WebSocket;
  matchId: string;
  ip: string;
  isAlive: boolean;
  replaying: boolean;
  lastSentSeq: number;
  buffer: BufferedMessage[];
}

export type WsHubDb = {
  ball: {
    findMany: (params: { filter: { matchId: string }; sort?: 1 | -1 }) => Promise<BallDocument[]>;
  };
};

export interface WsHubDependencies {
  db?: WsHubDb;
}

export function matchEventsChannel(matchId: string): string {
  return `${CHANNEL_PREFIX}${matchId}${CHANNEL_SUFFIX}`;
}

export class ReplaySafeWsHub {
  private wss: WebSocketServer | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private clientsByMatch = new Map<string, Set<ClientState>>();
  private connectionsByIp = new Map<string, number>();
  private redisSubscribed = false;
  private readonly db: WsHubDb;

  constructor(db: WsHubDb) {
    this.db = db;
  }

  attach(server: HttpServer): WebSocketServer {
    if (this.wss) {
      return this.wss;
    }

    const wss = new WebSocketServer({ server, path: '/ws' });
    this.wss = wss;

    wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    // Cross-instance fan-out: every instance subscribes to the shared Redis
    // pattern channel and dispatches received events to its local clients.
    // When Redis is unavailable the publish path falls back to local dispatch,
    // so single-instance behaviour is unchanged.
    const subscribe = () => {
      redisSub
        .psubscribe(CHANNEL_PATTERN)
        .then(() => {
          this.redisSubscribed = true;
        })
        .catch((err: Error) => {
          console.warn('[wsHub] pub/sub subscribe failed:', err.message);
        });
    };
    redisSub.on('ready', subscribe);
    subscribe();
    redisSub.on('pmessage', (_pattern: string, _channel: string, raw: string) => {
      try {
        const envelope = JSON.parse(raw) as PubSubEnvelope;
        // Ignore our own events: they are already dispatched locally.
        if (envelope.instanceId === INSTANCE_ID) {
          return;
        }
        this.dispatchToLocalClients(envelope.event, JSON.stringify(envelope.event));
      } catch {
        console.warn('[wsHub] dropped malformed pub/sub payload');
      }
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

  async publishBall(
    matchId: string,
    ball: BallDocument,
    scoreboard: Scoreboard,
  ): Promise<void> {
    const event: BallBroadcastEvent = {
      type: 'ball',
      matchId,
      seq: ball.seq,
      ball,
      scoreboard,
    };
    this.broadcast(event);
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
    this.broadcast(event);
  }

  async publishMatchReset(matchId: string): Promise<void> {
    const event: MatchResetBroadcastEvent = {
      type: 'match_reset',
      matchId,
    };
    this.broadcast(event);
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
    this.broadcast(event);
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
    this.broadcast(event);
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
    this.broadcast(event);
  }

  /**
   * Fan an event out to this instance's clients and, when Redis is ready, to
   * every other backend instance via the shared pub/sub channel. Without
   * Redis the behaviour is identical to single-instance local dispatch.
   */
  broadcast(event: HubEvent): void {
    this.dispatchToLocalClients(event);

    if (redisPub.status !== 'ready') {
      return;
    }
    const channel = `${CHANNEL_PREFIX}${event.matchId}${CHANNEL_SUFFIX}`;
    const envelope: PubSubEnvelope = { instanceId: INSTANCE_ID, event };
    redisPub.publish(channel, JSON.stringify(envelope)).catch((err: Error) => {
      console.warn('[wsHub] pub/sub publish failed:', err.message);
    });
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

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const rawUrl = req.url ?? '/ws';
    const url = new URL(rawUrl, 'http://localhost');
    const matchId = url.searchParams.get('matchId')?.trim() || 'demo';
    const rawSince = url.searchParams.get('since');
    const parsedSince = rawSince ? Number.parseInt(rawSince, 10) : 0;
    let since = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';

    // Per-IP connection cap: clients only ever listen, so this bounds
    // connection floods without affecting normal usage.
    const currentConnections = this.connectionsByIp.get(ip) ?? 0;
    if (currentConnections >= MAX_CONNECTIONS_PER_IP) {
      ws.close(1013, 'Too many connections from your address');
      return;
    }
    this.connectionsByIp.set(ip, currentConnections + 1);

    const client: ClientState = {
      ws,
      matchId,
      ip,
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
          filter: { matchId },
          sort: 1,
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

      const prefixBalls: BallDocument[] = [];
      for (const ball of allBalls) {
        prefixBalls.push(ball);
        if (ball.seq > since) {
          const scoreboard = calculateScoreboard(prefixBalls.map(sanitizeBallForScoreboard));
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
    if (!clients || !clients.delete(client)) {
      // Already removed (close + error can both fire); avoid double-counting.
      return;
    }
    const remaining = (this.connectionsByIp.get(client.ip) ?? 1) - 1;
    if (remaining <= 0) {
      this.connectionsByIp.delete(client.ip);
    } else {
      this.connectionsByIp.set(client.ip, remaining);
    }
    if (clients.size === 0) {
      this.clientsByMatch.delete(client.matchId);
    }
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          client.ws.terminate();
        }
      }
      this.clientsByMatch.clear();
      this.connectionsByIp.clear();
      if (this.redisSubscribed) {
        this.redisSubscribed = false;
        redisSub.punsubscribe(CHANNEL_PATTERN).catch(() => {
          // Redis already gone; nothing to clean up.
        });
      }
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }
  }
}

const defaultWsHubDb: WsHubDb = {
  ball: {
    findMany: async ({ filter, sort }) => {
      const db = getDb();
      const collection = db.collection<BallDocument>('balls');
      const cursor = collection.find({ matchId: filter.matchId });
      if (sort === 1) {
        cursor.sort({ seq: 1 });
      } else if (sort === -1) {
        cursor.sort({ seq: -1 });
      }
      return (await cursor.toArray()) as unknown as BallDocument[];
    },
  },
};

export const wsHub = new ReplaySafeWsHub(defaultWsHubDb);
