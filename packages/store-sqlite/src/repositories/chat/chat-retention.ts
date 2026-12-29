import { and, asc, inArray, lt, ne } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import { chatConversations, chatMessages } from '../../schema';

const PRUNE_CHUNK_SIZE = 500;

const deleteOldestMessages = (db: RelayDb, cutoff: number): number =>
  db
    .delete(chatMessages)
    .where(
      inArray(
        chatMessages.seq,
        db
          .select({ seq: chatMessages.seq })
          .from(chatMessages)
          .where(lt(chatMessages.sentAtTs, cutoff))
          .orderBy(asc(chatMessages.sentAtTs))
          .limit(PRUNE_CHUNK_SIZE),
      ),
    )
    .run().changes;

const clearExpiredPreviews = (db: RelayDb, cutoff: number): void => {
  db.update(chatConversations)
    .set({ latestText: '' })
    .where(and(lt(chatConversations.latestSentAtTs, cutoff), ne(chatConversations.latestText, '')))
    .run();
};

export interface PruneStep {
  readonly removed: number;
  readonly finished: boolean;
}

export const pruneStep = (db: RelayDb, cutoff: number): PruneStep => {
  const removed = deleteOldestMessages(db, cutoff);
  if (removed === PRUNE_CHUNK_SIZE) {
    return { removed, finished: false };
  }
  clearExpiredPreviews(db, cutoff);
  return { removed, finished: true };
};
