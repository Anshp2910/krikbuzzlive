import { MongoClient, Db, ClientSession, Collection as MongoCollection, Document, FindCursor, ChangeStream } from 'mongodb';

let client: MongoClient | null = null;
let db: Db | null = null;

type Collection = MongoCollection<Document>;

/** In-memory placeholder used only when DATABASE_URL is not a MongoDB URI. */
class MongoPlaceholderDb {
  readonly state = new Map<string, MongoPlaceholderCollection>();

  collection(name: string): MongoPlaceholderCollection {
    if (!this.state.has(name)) {
      this.state.set(name, new MongoPlaceholderCollection(name));
    }
    return this.state.get(name)!;
  }

  command(_command: Document): Promise<Document> {
    return Promise.resolve({ ok: 1 } as Document);
  }

  // Satisfy Db where callers only need the methods above.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

class MongoPlaceholderCollection {
  constructor(public readonly name: string) {}

  async findOne(_filter?: Document): Promise<Document | null> {
    return null;
  }

  async insertOne(_doc: Document): Promise<{ acknowledged: boolean }> {
    return { acknowledged: true };
  }

  async insertMany(_docs: Document[]): Promise<{ acknowledged: boolean }> {
    return { acknowledged: true };
  }

  async deleteMany(_filter?: Document): Promise<{ acknowledged: boolean; deletedCount: number }> {
    return { acknowledged: true, deletedCount: 0 };
  }

  async updateOne(_filter?: Document, _update?: Document): Promise<{ acknowledged: boolean; matchedCount: number; modifiedCount: number }> {
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
  }

  find(_filter?: Document): MongoPlaceholderCursor {
    return new MongoPlaceholderCursor();
  }

  countDocuments(): Promise<number> {
    return Promise.resolve(0);
  }

  // Satisfy the narrow call sites that only use these methods.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

class MongoPlaceholderCursor {
  private _items: Document[] = [];

  addItem(item: Document): void {
    this._items.push(item);
  }

  async next(): Promise<Document | null> {
    if (this._items.length === 0) {
      return null;
    }
    return this._items.shift()!;
  }

  async toArray(): Promise<Document[]> {
    return [...this._items];
  }

  async count(): Promise<number> {
    return this._items.length;
  }

  sort(): MongoPlaceholderCursor {
    return this;
  }

  limit(): MongoPlaceholderCursor {
    return this;
  }

  project(): MongoPlaceholderCursor {
    return this;
  }
}

export async function connectMongoDB(): Promise<Db> {
  if (db) {
    return db;
  }

  const uri = process.env.DATABASE_URL;
  if (!uri) {
    throw new Error('Missing DATABASE_URL. Set your MongoDB connection string.');
  }

  const mongoUnavailable = !uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://');
  let clientUri = uri;
  if (mongoUnavailable) {
    console.warn(
      '[mongodb] DATABASE_URL is not a MongoDB connection string. ' +
        'MongoDB features will be unavailable until DATABASE_URL is corrected.',
    );
    const placeholderDb =
      uri.includes('@') ? uri.split('@')[1]?.split('/')[0] || 'krikbuzz-fallback' : 'krikbuzz-fallback';
    clientUri = `mongodb://127.0.0.1:27017/${encodeURIComponent(placeholderDb)}`;
  }

  const realClient = new MongoClient(clientUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });

  try {
    await realClient.connect();
  } catch (error) {
    if (mongoUnavailable) {
      console.warn(
        '[mongodb] skipping real MongoDB connect until DATABASE_URL is corrected; ' +
          'running in degraded mode with an in-memory placeholder.',
      );
      db = new MongoPlaceholderDb() as unknown as Db;
      client = null;
      return db;
    }
    console.error('[mongodb] failed to connect:', error instanceof Error ? error.message : String(error));
    throw error;
  }

  if (mongoUnavailable) {
    console.warn(
      '[mongodb] DATABASE_URL is not a MongoDB connection string. ' +
        'MongoDB features will be unavailable until DATABASE_URL is corrected.',
    );
    db = new MongoPlaceholderDb() as unknown as Db;
    client = null;
    return db;
  }

  client = realClient;
  db = client.db();
  return db;
}

export function getDb(): Db {
  if (!db) {
    throw new Error('MongoDB is not connected yet.');
  }
  return db;
}

export async function startSession(): Promise<ClientSession> {
  if (!client) {
    throw new Error('MongoDB client not initialized');
  }
  return client.startSession();
}

export async function disconnectMongoDB(): Promise<void> {
  if (client) {
    await client.close(true);
    client = null;
    db = null;
  }
}
