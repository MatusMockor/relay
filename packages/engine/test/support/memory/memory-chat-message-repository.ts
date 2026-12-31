import {
  type ChatConversationId,
  isChatConversationShown,
  isUnreadChatMessage,
  chatMessageId,
  type ChatMessageId,
  type ChatTs,
  compareChatTs,
  parseChatConversationId,
  parseChatMessageId,
} from '@relay/shared/domain';
import { ValidationError } from '../../../src';
import type {
  ChatAwaitingMessagesQuery,
  ChatFollowingMessagesQuery,
  ChatMessageBatch,
  ChatMessagePageQuery,
  ChatMessageRecord,
  ChatMessageRecordPage,
  ChatMessageRepository,
  ChatMessageSearchQuery,
  ChatUnreadCounts,
} from '../../../src';
import type { MemoryChatTables } from './memory-chat-tables';
import { matchesEveryPhrase, toSearchPhrases } from './search-text-match';

const rootTsOf = (message: ChatMessageRecord): ChatTs => message.threadTs ?? message.ts;

const inChannel = (message: ChatMessageRecord): boolean =>
  rootTsOf(message) === message.ts || message.alsoInChannel;

const isOwnBatch = ({ conversationId, messages, syncState }: ChatMessageBatch): boolean =>
  messages.every(
    (message) =>
      message.conversationId === conversationId &&
      message.id === chatMessageId(conversationId, message.ts),
  ) &&
  (syncState === null || syncState.conversationId === conversationId);

const byTs = (left: ChatMessageRecord, right: ChatMessageRecord): number =>
  compareChatTs(left.ts, right.ts);

export class MemoryChatMessageRepository implements ChatMessageRepository {
  readonly batches: ChatMessageBatch[] = [];

  constructor(private readonly tables: MemoryChatTables) {}

  applyBatch(batch: ChatMessageBatch): Promise<void> {
    if (!this.tables.conversations.has(batch.conversationId) || !isOwnBatch(batch)) {
      return Promise.reject(new ValidationError('The chat batch does not match a conversation'));
    }
    this.batches.push(batch);
    batch.messages.forEach((message) => this.tables.messages.set(message.id, message));
    batch.removedIds
      .filter((id) => parseChatMessageId(id).conversationId === batch.conversationId)
      .forEach((id) => this.tables.messages.delete(id));
    if (batch.syncState !== null) {
      this.tables.syncStates.set(batch.conversationId, batch.syncState);
    }
    return Promise.resolve();
  }

  findById(id: ChatMessageId): Promise<ChatMessageRecord | null> {
    return Promise.resolve(this.tables.messages.get(id) ?? null);
  }

  page({ conversationId, before, limit }: ChatMessagePageQuery): Promise<ChatMessageRecordPage> {
    const older = this.channel(conversationId).filter(
      ({ ts }) => before === null || compareChatTs(ts, before) < 0,
    );
    const messages = older.slice(-limit);
    const nextBefore = older.length > messages.length ? (messages[0]?.ts ?? null) : null;
    return Promise.resolve({ messages, nextBefore });
  }

  following({
    conversationId,
    after,
    limit,
  }: ChatFollowingMessagesQuery): Promise<ChatMessageRecord[]> {
    const newer = this.channel(conversationId).filter(({ ts }) => compareChatTs(ts, after) > 0);
    return Promise.resolve(newer.slice(0, limit));
  }

  thread(conversationId: ChatConversationId, threadTs: ChatTs): Promise<ChatMessageRecord[]> {
    return Promise.resolve(
      this.of(conversationId).filter((message) => rootTsOf(message) === threadTs),
    );
  }

  latest(conversationId: ChatConversationId): Promise<ChatMessageRecord | null> {
    return Promise.resolve(this.channel(conversationId).at(-1) ?? null);
  }

  countUnread(conversationId: ChatConversationId, after: ChatTs | null): Promise<ChatUnreadCounts> {
    const unread = this.channel(conversationId).filter(
      (message) =>
        !message.isOwn &&
        !message.isSystem &&
        (after === null || compareChatTs(message.ts, after) > 0),
    );
    const mentionCount = unread.filter(({ mentionsSelf }) => mentionsSelf).length;
    return Promise.resolve({ unreadCount: unread.length, mentionCount });
  }

  latestAwaiting({
    conversationIds,
    mentionsOnly,
  }: ChatAwaitingMessagesQuery): Promise<ChatMessageRecord[]> {
    const found = conversationIds.flatMap((id) => {
      const lastReadTs = this.tables.conversations.get(id)?.lastReadTs ?? null;
      const latest = this.channel(id).findLast(
        (message) =>
          isUnreadChatMessage(message, lastReadTs) &&
          (!mentionsOnly || message.mentionsSelf) &&
          !this.isAnswered(message),
      );
      return latest === undefined ? [] : [latest];
    });
    return Promise.resolve(found);
  }

  awaitingReplies(threadLimit: number): Promise<ChatMessageRecord[]> {
    const threads = new Map<string, ChatMessageRecord[]>();
    [...this.tables.messages.values()]
      .filter((message) => message.awaitsOwner && this.isInReach(message))
      .sort((left, right) => byTs(right, left))
      .forEach((message) => {
        const key = `${message.conversationId}:${rootTsOf(message)}`;
        const newest = threads.get(key) ?? [];
        const isCovered = newest.some(({ mentionsSelf }) => mentionsSelf === message.mentionsSelf);
        threads.set(key, isCovered ? newest : [...newest, message]);
      });
    const found = [...threads.values()].slice(0, threadLimit).flat();
    return Promise.resolve(found.sort((left, right) => byTs(right, left)));
  }

  search({
    text,
    connectionIds,
    conversationId: within,
    limit,
  }: ChatMessageSearchQuery): Promise<ChatMessageRecord[]> {
    const phrases = toSearchPhrases(text);
    const found = [...this.tables.messages.values()]
      .filter(({ conversationId }) =>
        connectionIds.includes(parseChatConversationId(conversationId).connectionId),
      )
      .filter(({ conversationId }) => within === null || conversationId === within)
      .filter((message) => matchesEveryPhrase([message.text, message.authorName], phrases))
      .sort((left, right) => byTs(right, left));
    return Promise.resolve(found.slice(0, limit));
  }

  delete(id: ChatMessageId): Promise<boolean> {
    return Promise.resolve(this.tables.messages.delete(id));
  }

  prune(sentBefore: string): Promise<number> {
    const expired = [...this.tables.messages.values()].filter(
      ({ sentAt }) => Date.parse(sentAt) < Date.parse(sentBefore),
    );
    expired.forEach(({ id }) => this.tables.messages.delete(id));
    this.clearExpiredPreviews(sentBefore);
    return Promise.resolve(expired.length);
  }

  private clearExpiredPreviews(sentBefore: string): void {
    this.tables.conversations.forEach((conversation, id) => {
      const { latest } = conversation;
      if (latest === null || Date.parse(latest.sentAt) >= Date.parse(sentBefore)) {
        return;
      }
      this.tables.conversations.set(id, { ...conversation, latest: { ...latest, text: '' } });
    });
  }

  private isInReach(message: ChatMessageRecord): boolean {
    const conversation = this.tables.conversations.get(message.conversationId);
    if (conversation === undefined || conversation.archived) {
      return false;
    }
    const connection = this.tables.connections.get(conversation.connectionId);
    if (connection === undefined || !isChatConversationShown(connection, conversation)) {
      return false;
    }
    if (conversation.muted && !message.mentionsSelf) {
      return false;
    }
    return !inChannel(message) || isUnreadChatMessage(message, conversation.lastReadTs);
  }

  private isAnswered(message: ChatMessageRecord): boolean {
    return this.of(message.conversationId).some(
      (later) =>
        later.isOwn &&
        compareChatTs(later.ts, message.ts) > 0 &&
        (inChannel(later) || rootTsOf(later) === rootTsOf(message)),
    );
  }

  private channel(conversationId: ChatConversationId): ChatMessageRecord[] {
    return this.of(conversationId).filter(inChannel);
  }

  private of(conversationId: ChatConversationId): ChatMessageRecord[] {
    return [...this.tables.messages.values()]
      .filter((message) => message.conversationId === conversationId)
      .sort(byTs);
  }
}
