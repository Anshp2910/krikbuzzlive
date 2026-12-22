export type MongoCollection = import('mongodb').Collection;

export function collection(db: import('mongodb').Db, name: string): MongoCollection {
  return db.collection(name);
}
