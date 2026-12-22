import { BallDocument } from './routes/matches';

declare module './services/wsHub' {
  interface WsHubDb {
    ball: {
      findMany: (params: { filter: { matchId: string }; sort?: 1 | -1 }) => Promise<BallDocument[]>;
    };
  }
}
