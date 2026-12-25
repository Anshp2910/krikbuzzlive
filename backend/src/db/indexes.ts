import { Db, ObjectId } from 'mongodb';

/**
 * Ensures the indexes the app relies on. Safe to run on every boot.
 *
 * - predictions: unique per (matchId, userId, innings, over) so a double
 *   submit (double-click / retried request) can never award points twice.
 * - balls: sorted replay queries are per-match by seq.
 * - chat_messages: history is queried per-match sorted by createdAt.
 */
export async function ensureIndexes(db: Db): Promise<void> {
  try {
    const predictions = db.collection('predictions');

    // Deduplicate before building the unique index so a database that already
    // contains races can still come up. Keep the earliest prediction.
    const dupGroups = await predictions
      .aggregate<{ _id: Record<string, unknown>; ids: ObjectId[]; n: number }>([
        {
          $group: {
            _id: {
              matchId: '$matchId',
              userId: '$userId',
              innings: '$innings',
              over: '$over',
            },
            ids: { $push: '$_id' },
            n: { $sum: 1 },
          },
        },
        { $match: { n: { $gt: 1 } } },
      ])
      .toArray();

    for (const group of dupGroups) {
      const [, ...duplicates] = group.ids;
      if (duplicates.length > 0) {
        await predictions.deleteMany({ _id: { $in: duplicates } });
        console.warn(
          `[indexes] removed ${duplicates.length} duplicate prediction(s) for over ${String(group._id.over)}`,
        );
      }
    }

    await predictions.createIndex(
      { matchId: 1, userId: 1, innings: 1, over: 1 },
      { unique: true },
    );
    await db.collection('balls').createIndex({ matchId: 1, seq: 1 });
    await db
      .collection('chat_messages')
      .createIndex({ matchId: 1, createdAt: -1 });
    await db.collection('matches').createIndex({ slug: 1 });
  } catch (error) {
    // Index creation must never block startup, but failures are loud.
    console.error('[indexes] failed to ensure indexes:', error);
  }
}
