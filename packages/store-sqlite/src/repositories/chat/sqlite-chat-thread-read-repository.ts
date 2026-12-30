import type { ChatThreadReadRepository, ChatThreadReads } from '@relay/engine';
import { type ChatConversationId, type ChatTs, ChatTsSchema } from '@relay/shared/domain';
import { and, eq, lt, lte } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import {
  chatConnections,
  chatConversations,
  chatMessages,
  chatThreadReads as reads,
} from '../../schema';

const savePosition = (
  db: RelayDb,
  conversationId: ChatConversationId,
  rootTs: ChatTs,
  lastReadTs: ChatTs,
): void => {
  db.insert(reads)
    .values({ conversationId, rootTs, lastReadTs })
    .onConflictDoUpdate({
      target: [reads.conversationId, reads.rootTs],
      set: { lastReadTs },
      setWhere: lt(reads.lastReadTs, lastReadTs),
    })
    .run();
};

const settleReplies = (
  db: RelayDb,
  conversationId: ChatConversationId,
  rootTs: ChatTs,
  lastReadTs: ChatTs,
): number =>
  db
    .update(chatMessages)
    .set({ awaitsOwner: false })
    .where(
      and(
        eq(chatMessages.conversationId, conversationId),
        eq(chatMessages.rootTs, rootTs),
        lte(chatMessages.ts, lastReadTs),
        eq(chatMessages.awaitsOwner, true),
      ),
    )
    .run().changes;

export class SqliteChatThreadReadRepository implements ChatThreadReadRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  find(conversationId: ChatConversationId, threadTs: ChatTs): Promise<ChatTs | null> {
    return this.executor.read((db) => {
      const row = db
        .select({ lastReadTs: reads.lastReadTs })
        .from(reads)
        .where(and(eq(reads.conversationId, conversationId), eq(reads.rootTs, threadTs)))
        .get();
      return row === undefined ? null : ChatTsSchema.parse(row.lastReadTs);
    });
  }

  trackedSince(conversationId: ChatConversationId): Promise<string | null> {
    return this.executor.read((db) => {
      const row = db
        .select({
          createdAt: chatConnections.createdAt,
          repliesSince: chatConnections.repliesSince,
        })
        .from(chatConversations)
        .innerJoin(chatConnections, eq(chatConnections.id, chatConversations.connectionId))
        .where(eq(chatConversations.id, conversationId))
        .get();
      return row === undefined ? null : (row.repliesSince ?? row.createdAt);
    });
  }

  advance(conversationId: ChatConversationId, positions: ChatThreadReads): Promise<boolean> {
    if (positions.size === 0) {
      return Promise.resolve(false);
    }
    return this.executor.execute((db) => {
      const settled = [...positions].map(([rootTs, lastReadTs]) => {
        savePosition(db, conversationId, rootTs, lastReadTs);
        return settleReplies(db, conversationId, rootTs, lastReadTs);
      });
      return settled.some((count) => count > 0);
    });
  }

  prune(readBefore: ChatTs): Promise<number> {
    return this.executor.execute(
      (db) => db.delete(reads).where(lt(reads.lastReadTs, readBefore)).run().changes,
    );
  }
}
