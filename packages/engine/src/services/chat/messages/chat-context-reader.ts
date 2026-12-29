import {
  type ChatMessage,
  type ChatMessageId,
  chatMessageId,
  type ChatMessagesAround,
  type ChatMessagesAroundInput,
} from '@relay/shared/domain';
import { NotFoundError } from '../../../errors';
import type { ChatLookup } from '../shared/chat-lookup';
import { toChatMessage } from '../shared/chat-message-mapper';
import { isInChannel } from '../shared/chat-threading';
import { followingChatTs } from '../shared/chat-ts';
import type { ChatNewerReader } from './chat-newer-reader';
import type { ChatPageReader } from './chat-page-reader';

export interface ChatContextReaderParts {
  readonly lookup: ChatLookup;
  readonly pages: ChatPageReader;
  readonly newer: ChatNewerReader;
}

export class ChatContextReader {
  constructor(private readonly parts: ChatContextReaderParts) {}

  async around({
    conversationId,
    ts,
    limit,
  }: ChatMessagesAroundInput): Promise<ChatMessagesAround> {
    const context = await this.parts.lookup.conversation(conversationId);
    const before = followingChatTs(ts);
    const older = await this.parts.pages.list({ conversationId, before, limit });
    const newer = await this.parts.newer.after(context, ts, limit);
    const missed = older.messages.some((message) => message.ts === ts)
      ? null
      : await this.missed(chatMessageId(conversationId, ts));
    return {
      messages: [...older.messages, ...(missed === null ? [] : [missed]), ...newer.messages],
      nextBefore: older.nextBefore,
      hasNewer: newer.hasNewer || missed !== null,
    };
  }

  private async missed(id: ChatMessageId): Promise<ChatMessage | null> {
    try {
      const { message } = await this.parts.lookup.message(id);
      return isInChannel(message) ? toChatMessage(message) : null;
    } catch (error) {
      if (error instanceof NotFoundError) {
        return null;
      }
      throw error;
    }
  }
}
