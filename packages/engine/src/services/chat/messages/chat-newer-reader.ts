import {
  type ChatConversationId,
  type ChatMessage,
  type ChatTs,
  compareChatTs,
} from '@relay/shared/domain';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { chatCoverageOf } from '../shared/chat-coverage';
import type { ChatIngest } from '../shared/chat-ingest';
import type { ChatConversationContext } from '../shared/chat-lookup';
import { toChatMessage } from '../shared/chat-message-mapper';
import { byChatTs, isInChannel } from '../shared/chat-threading';
import type { ChatFollowingHistory } from './chat-following-history';

export interface ChatNewerReaderParts {
  readonly following: ChatFollowingHistory;
  readonly ingest: ChatIngest;
}

export interface NewerChatMessages {
  readonly messages: ChatMessage[];
  readonly hasNewer: boolean;
}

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
    const remote = await this.parts.following.after(context, after, limit);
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
