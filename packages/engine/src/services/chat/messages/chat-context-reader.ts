import type { ChatMessagesAround, ChatMessagesAroundInput } from '@relay/shared/domain';
import type { ChatLookup } from '../shared/chat-lookup';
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
    return {
      messages: [...older.messages, ...newer.messages],
      nextBefore: older.nextBefore,
      hasNewer: newer.hasNewer,
    };
  }
}
