import { and, asc, inArray, lt, ne } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import { chatConversations, chatMessages } from '../../schema';

export const PRUNE_CHUNK_SIZE = 500;

export const pruneMessageChunk = (db: RelayDb, cutoff: number): number =>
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

export const clearExpiredPreviews = (db: RelayDb, cutoff: number): void => {
  db.update(chatConversations)
    .set({ latestText: '' })
    .where(and(lt(chatConversations.latestSentAtTs, cutoff), ne(chatConversations.latestText, '')))
    .run();
};
