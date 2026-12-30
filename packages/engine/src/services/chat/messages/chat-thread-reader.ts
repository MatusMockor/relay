import {
  type ChatConnectionId,
  type ChatMessage,
  type ChatMessageId,
  chatMessageId,
  type ChatThreadInput,
  compareChatTs,
} from '@relay/shared/domain';
import type {
  ChatMessageRecord,
  RemoteChatMessage,
  RemoteChatMessagePage,
} from '../../../model/chat';
import type { ChatDeps, ChatRepliesRequest } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest } from '../shared/chat-ingest';
import type { ChatConversationContext, ChatLookup } from '../shared/chat-lookup';
import { toChatMessage } from '../shared/chat-message-mapper';
import { settledBefore } from '../shared/chat-settled';
import { byChatTs, isThreadReply } from '../shared/chat-threading';

const REPLIES_PAGE_SIZE = 200;
const MAX_REPLY_PAGES = 50;
const FRESH_MS = 60_000;

export interface ChatThreadReaderParts {
  readonly gateway: ChatGateway;
  readonly lookup: ChatLookup;
  readonly ingest: ChatIngest;
}

type ThreadReplies = Pick<RemoteChatMessagePage, 'messages' | 'incomplete'>;

const uniqueById = (messages: readonly ChatMessageRecord[]): ChatMessageRecord[] => [
  ...new Map(messages.map((message) => [message.id, message])).values(),
];

export class ChatThreadReader {
  private readonly fetchedAt = new Map<ChatMessageId, number>();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock' | 'logger'>,
    private readonly parts: ChatThreadReaderParts,
  ) {}

  async thread(input: ChatThreadInput): Promise<ChatMessage[]> {
    const context = await this.parts.lookup.conversation(input.conversationId);
    const stored = await this.stored(input);
    const rootId = chatMessageId(input.conversationId, input.threadTs);
    if (this.isFresh(rootId) && stored.some(({ id }) => id === rootId)) {
      return stored.map(toChatMessage);
    }
    try {
      const fetched = await this.refresh(context, input, stored);
      const kept = await this.stored(input);
      const keptIds = new Set(kept.map(({ id }) => id));
      const passing = uniqueById(fetched.filter(({ id }) => !keptIds.has(id)));
      this.remember(rootId, passing.length === 0);
      return [...kept, ...passing].sort(byChatTs).map(toChatMessage);
    } catch (error) {
      if (stored.length === 0) {
        throw error;
      }
      this.deps.logger.warn('Failed to refresh a chat thread', {
        conversationId: input.conversationId,
        error,
      });
      return stored.map(toChatMessage);
    }
  }

  private async refresh(
    context: ChatConversationContext,
    input: ChatThreadInput,
    stored: readonly ChatMessageRecord[],
  ): Promise<ChatMessageRecord[]> {
    const requestedAt = this.parts.ingest.position();
    const { messages: remote, incomplete } = await this.fetchAll(context, input);
    const present = new Set(remote.map(({ ts }) => ts));
    const settledTs = settledBefore(this.deps.clock);
    const removedIds = (incomplete ? [] : stored)
      .filter(
        (message) =>
          isThreadReply(message) &&
          !present.has(message.ts) &&
          compareChatTs(message.ts, settledTs) < 0,
      )
      .map(({ id }) => id);
    return this.parts.ingest.apply({
      connection: context.connection,
      conversationId: input.conversationId,
      messages: remote,
      source: 'page',
      announce: false,
      requestedAt,
      removedIds,
    });
  }

  private async fetchAll(
    { connection, externalId }: ChatConversationContext,
    { threadTs }: ChatThreadInput,
  ): Promise<ThreadReplies> {
    const messages: RemoteChatMessage[] = [];
    const requested = new Set<string | null>();
    let incomplete = false;
    let cursor: string | null = null;
    do {
      requested.add(cursor);
      const page: RemoteChatMessagePage = await this.fetchPage(connection.id, {
        externalId,
        threadTs,
        oldest: null,
        cursor,
        limit: REPLIES_PAGE_SIZE,
      });
      messages.push(...page.messages);
      incomplete = incomplete || page.incomplete;
      cursor = page.nextCursor;
    } while (cursor !== null && !requested.has(cursor) && requested.size < MAX_REPLY_PAGES);
    return { messages, incomplete: incomplete || cursor !== null };
  }

  private fetchPage(
    connectionId: ChatConnectionId,
    request: ChatRepliesRequest,
  ): Promise<RemoteChatMessagePage> {
    return this.parts.gateway.call(connectionId, (provider, access) =>
      provider.replies(access, request),
    );
  }

  private stored({ conversationId, threadTs }: ChatThreadInput): Promise<ChatMessageRecord[]> {
    return this.deps.repositories.messages.thread(conversationId, threadTs);
  }

  private isFresh(rootId: ChatMessageId): boolean {
    const fetchedAt = this.fetchedAt.get(rootId);
    return fetchedAt !== undefined && fetchedAt > this.now() - FRESH_MS;
  }

  private remember(rootId: ChatMessageId, complete: boolean): void {
    const now = this.now();
    [...this.fetchedAt]
      .filter(([, fetchedAt]) => fetchedAt <= now - FRESH_MS)
      .forEach(([id]) => this.fetchedAt.delete(id));
    if (!complete) {
      return;
    }
    this.fetchedAt.set(rootId, now);
  }

  private now(): number {
    return this.deps.clock.now().getTime();
  }
}
