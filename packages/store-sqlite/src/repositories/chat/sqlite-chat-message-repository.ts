import type {
  ChatAwaitingMessagesQuery,
  ChatAwaitingRepliesQuery,
  ChatFollowingMessagesQuery,
  ChatMessageBatch,
  ChatMessagePageQuery,
  ChatMessageRecord,
  ChatMessageRecordPage,
  ChatMessageRepository,
  ChatMessageSearchQuery,
  ChatUnreadCounts,
} from '@relay/engine';
import type { ChatConversationId, ChatMessageId, ChatTs } from '@relay/shared/domain';
import { eq } from 'drizzle-orm';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import { toChatMessageRecord } from '../../mappers/chat-message-mapper';
import { toTimestamp } from '../../mappers/timestamp';
import { assertPageLimit } from '../../pagination/page-limit';
import { chatMessages } from '../../schema';
import { chunked } from '../chunked';
import { toFtsMatchExpression } from '../threads/fts-match-expression';
import { awaitingQuery, awaitingRepliesQuery } from './chat-awaiting-query';
import { writeChatMessageBatch } from './chat-message-batch-writer';
import {
  channelPageQuery,
  followingQuery,
  searchQuery,
  threadQuery,
  unreadQuery,
} from './chat-message-queries';
import { pruneStep } from './chat-retention';

export class SqliteChatMessageRepository implements ChatMessageRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  applyBatch(batch: ChatMessageBatch): Promise<void> {
    return this.executor.execute((db) => {
      writeChatMessageBatch(db, batch);
    });
  }

  findById(id: ChatMessageId): Promise<ChatMessageRecord | null> {
    return this.executor.read((db) => {
      const row = db.select().from(chatMessages).where(eq(chatMessages.id, id)).get();
      return row === undefined ? null : toChatMessageRecord(row);
    });
  }

  page(query: ChatMessagePageQuery): Promise<ChatMessageRecordPage> {
    return this.executor.read((db) => {
      const limit = assertPageLimit(query.limit);
      const rows = channelPageQuery(db, { ...query, limit: limit + 1 }).all();
      const messages = rows.slice(0, limit).map(toChatMessageRecord).reverse();
      return {
        messages,
        nextBefore: rows.length > limit ? (messages[0]?.ts ?? null) : null,
      };
    });
  }

  following(query: ChatFollowingMessagesQuery): Promise<ChatMessageRecord[]> {
    return this.executor.read((db) => followingQuery(db, query).all().map(toChatMessageRecord));
  }

  thread(conversationId: ChatConversationId, threadTs: ChatTs): Promise<ChatMessageRecord[]> {
    return this.executor.read((db) =>
      threadQuery(db, conversationId, threadTs).all().map(toChatMessageRecord),
    );
  }

  latest(conversationId: ChatConversationId): Promise<ChatMessageRecord | null> {
    return this.executor.read((db) => {
      const row = channelPageQuery(db, { conversationId, before: null, limit: 1 }).get();
      return row === undefined ? null : toChatMessageRecord(row);
    });
  }

  countUnread(conversationId: ChatConversationId, after: ChatTs | null): Promise<ChatUnreadCounts> {
    return this.executor.read((db) => {
      const counts = unreadQuery(db, conversationId, after).get();
      return {
        unreadCount: counts?.unreadCount ?? 0,
        mentionCount: counts?.mentionCount ?? 0,
      };
    });
  }

  latestAwaiting(query: ChatAwaitingMessagesQuery): Promise<ChatMessageRecord[]> {
    return this.executor.read((db) =>
      chunked(query.conversationIds)
        .flatMap((ids) => awaitingQuery(db, ids, query.mentionsOnly).all())
        .map(toChatMessageRecord),
    );
  }

  awaitingReplies(query: ChatAwaitingRepliesQuery): Promise<ChatMessageRecord[]> {
    return this.executor.read((db) =>
      awaitingRepliesQuery(db, query).all().map(toChatMessageRecord),
    );
  }

  search(query: ChatMessageSearchQuery): Promise<ChatMessageRecord[]> {
    return this.executor.read((db) => {
      assertPageLimit(query.limit);
      const match = toFtsMatchExpression(query.text);
      if (match === null || query.connectionIds.length === 0) {
        return [];
      }
      return searchQuery(db, match, query).all().map(toChatMessageRecord);
    });
  }

  delete(id: ChatMessageId): Promise<boolean> {
    return this.executor.execute(
      (db) => db.delete(chatMessages).where(eq(chatMessages.id, id)).run().changes > 0,
    );
  }

  async prune(sentBefore: string): Promise<number> {
    const cutoff = toTimestamp(sentBefore);
    let step = await this.executor.execute((db) => pruneStep(db, cutoff));
    let total = step.removed;
    while (!step.finished) {
      step = await this.executor.execute((db) => pruneStep(db, cutoff));
      total += step.removed;
    }
    return total;
  }
}
