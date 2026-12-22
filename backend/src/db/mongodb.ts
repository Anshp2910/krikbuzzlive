import { MongoClient, Db, ClientSession } from 'mongodb';

let client: MongoClient | null = null;
let db: Db | null = null;

export async function connectMongoDB(): Promise<Db> {
  if (db) {
    return db;
  }

  const uri = process.env.DATABASE_URL;
  if (!uri) {
    throw new Error('Missing DATABASE_URL. Set your MongoDB connection string.');
  }

  client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });

  await client.connect();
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
