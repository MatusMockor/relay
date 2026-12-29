import {
  type ChatConversationId,
  type ChatMessage,
  type ChatTs,
  compareChatTs,
} from '@relay/shared/domain';
import type { ChatMessageRecord, RemoteChatMessage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { chatCoverageOf } from '../shared/chat-coverage';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest } from '../shared/chat-ingest';
import type { ChatConversationContext } from '../shared/chat-lookup';
import { toChatMessage } from '../shared/chat-message-mapper';
import { byChatTs, isInChannel } from '../shared/chat-threading';
import { chatTsOf } from '../shared/chat-ts';

export interface ChatNewerReaderParts {
  readonly gateway: ChatGateway;
  readonly ingest: ChatIngest;
}

export interface NewerChatMessages {
  readonly messages: ChatMessage[];
  readonly hasNewer: boolean;
}

interface RemoteSpan {
  readonly messages: readonly RemoteChatMessage[];
  readonly complete: boolean;
}

const HOUR_MS = 60 * 60 * 1_000;
const SPANS_MS = [1, 12, 24 * 7, 24 * 90].map((hours) => hours * HOUR_MS);
const SPAN_PAGE_SIZE = 200;
const NOTHING_NEWER: NewerChatMessages = { messages: [], hasNewer: true };

export class ChatNewerReader {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock' | 'logger'>,
    private readonly parts: ChatNewerReaderParts,
  ) {}

  async after(
    context: ChatConversationContext,
    ts: ChatTs,
    limit: number,
  ): Promise<NewerChatMessages> {
    const { id } = context.conversation;
    const state = await this.deps.repositories.syncStates.find(id);
    const { bottom, complete } = chatCoverageOf(state, this.deps.clock);
    if (complete || compareChatTs(ts, bottom) >= 0) {
      return this.stored(id, ts, limit);
    }
    return this.fetched(context, ts, limit).catch((error: unknown) => {
      this.deps.logger.warn('Failed to load newer chat messages', { conversationId: id, error });
      return NOTHING_NEWER;
    });
  }

  private async stored(
    conversationId: ChatConversationId,
    after: ChatTs,
    limit: number,
  ): Promise<NewerChatMessages> {
    const { messages } = this.deps.repositories;
    const found = await messages.following({ conversationId, after, limit: limit + 1 });
    return this.page(found, limit, false);
  }

  private async fetched(
    context: ChatConversationContext,
    after: ChatTs,
    limit: number,
  ): Promise<NewerChatMessages> {
    const requestedAt = this.parts.ingest.position();
    const remote = await this.remoteAfter(context, after, limit);
    const records = await this.parts.ingest.apply({
      connection: context.connection,
      conversationId: context.conversation.id,
      messages: remote,
      source: 'page',
      announce: false,
      requestedAt,
    });
    return this.page(records.filter(isInChannel).sort(byChatTs), limit, true);
  }

  private async remoteAfter(
    context: ChatConversationContext,
    after: ChatTs,
    limit: number,
  ): Promise<readonly RemoteChatMessage[]> {
    let found: readonly RemoteChatMessage[] = [];
    for (const spanMs of SPANS_MS) {
      const span = await this.span(context, after, spanMs);
      if (!span.complete) {
        return found;
      }
      found = span.messages;
      if (found.length >= limit) {
        return found;
      }
    }
    return found;
  }

  private async span(
    { connection, externalId }: ChatConversationContext,
    oldest: ChatTs,
    spanMs: number,
  ): Promise<RemoteSpan> {
    const latest = chatTsOf(new Date(Math.floor(Number(oldest) * 1_000) + spanMs));
    const page = await this.parts.gateway.call(connection.id, (provider, access) =>
      provider.history(access, {
        externalId,
        oldest,
        latest,
        cursor: null,
        limit: SPAN_PAGE_SIZE,
        awaited: true,
      }),
    );
    return { messages: page.messages, complete: page.nextCursor === null };
  }

  private page(
    found: readonly ChatMessageRecord[],
    limit: number,
    hasNewer: boolean,
  ): NewerChatMessages {
    return {
      messages: found.slice(0, limit).map(toChatMessage),
      hasNewer: hasNewer || found.length > limit,
    };
  }
}
