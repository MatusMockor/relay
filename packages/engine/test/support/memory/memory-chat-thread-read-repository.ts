import {
  type ChatConversationId,
  type ChatTs,
  compareChatTs,
  parseChatConversationId,
} from '@relay/shared/domain';
import type { ChatThreadReadRepository, ChatThreadReads } from '../../../src';
import type { MemoryChatTables } from './memory-chat-tables';

export class MemoryChatThreadReadRepository implements ChatThreadReadRepository {
  constructor(private readonly tables: MemoryChatTables) {}

  find(conversationId: ChatConversationId, threadTs: ChatTs): Promise<ChatTs | null> {
    return Promise.resolve(this.tables.threadReads.get(conversationId)?.get(threadTs) ?? null);
  }

  trackedSince(conversationId: ChatConversationId): Promise<string | null> {
    const { connectionId } = parseChatConversationId(conversationId);
    return Promise.resolve(this.tables.connections.get(connectionId)?.createdAt ?? null);
  }

  advance(conversationId: ChatConversationId, reads: ChatThreadReads): Promise<boolean> {
    const known = this.tables.threadReads.get(conversationId) ?? new Map<ChatTs, ChatTs>();
    this.tables.threadReads.set(conversationId, known);
    reads.forEach((ts, threadTs) => {
      const current = known.get(threadTs);
      if (current === undefined || compareChatTs(ts, current) > 0) {
        known.set(threadTs, ts);
      }
    });
    const read = [...this.tables.messages.values()].filter((message) => {
      const readTs = message.threadTs === null ? undefined : reads.get(message.threadTs);
      return (
        message.awaitsOwner &&
        message.conversationId === conversationId &&
        readTs !== undefined &&
        compareChatTs(message.ts, readTs) <= 0
      );
    });
    read.forEach((message) => {
      this.tables.messages.set(message.id, { ...message, awaitsOwner: false });
    });
    return Promise.resolve(read.length > 0);
  }

  prune(readBefore: ChatTs): Promise<number> {
    const expired = [...this.tables.threadReads.values()].flatMap((reads) =>
      [...reads]
        .filter(([, ts]) => compareChatTs(ts, readBefore) < 0)
        .map(([threadTs]) => reads.delete(threadTs)),
    );
    return Promise.resolve(expired.length);
  }
}
