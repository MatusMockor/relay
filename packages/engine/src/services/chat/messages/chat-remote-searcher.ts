import {
  type ChatConnectionId,
  type ChatConversation,
  chatConversationId,
  type ChatConversationId,
  chatMessageId,
  type ChatSearchHit,
  MAX_CHAT_PAGE_SIZE,
  parseChatConversationId,
} from '@relay/shared/domain';
import type { RemoteChatSearchHit } from '../../../model/chat';
import type { ChatDeps, ChatSearchPlace } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest } from '../shared/chat-ingest';

export interface RemoteChatSearch {
  readonly connectionId: ChatConnectionId;
  readonly query: string;
  readonly limit: number;
  readonly shown: ReadonlyMap<ChatConversationId, ChatConversation>;
  readonly within: ChatConversation | null;
}

export interface RemoteChatSearchOutcome {
  readonly hits: readonly ChatSearchHit[];
  readonly incomplete: boolean;
  readonly error: unknown;
}

export interface ChatRemoteSearcherParts {
  readonly gateway: ChatGateway;
  readonly ingest: Pick<ChatIngest, 'wasRemoved'>;
}

const placeOf = (conversation: ChatConversation | null): ChatSearchPlace | null => {
  if (conversation === null) {
    return null;
  }
  const { id, kind, name, memberId } = conversation;
  return { externalId: parseChatConversationId(id).externalId, kind, name, memberId };
};

export class ChatRemoteSearcher {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'logger'>,
    private readonly parts: ChatRemoteSearcherParts,
  ) {}

  async search(search: RemoteChatSearch): Promise<RemoteChatSearchOutcome> {
    const { connectionId, query, limit, within } = search;
    try {
      const page = await this.parts.gateway.call(connectionId, (provider, access) =>
        provider.search(access, { query, within: placeOf(within), limit: MAX_CHAT_PAGE_SIZE }),
      );
      const found = await Promise.all(page.hits.map((hit) => this.current(hit, search)));
      const hits = found.filter((hit) => hit !== null);
      return { hits, incomplete: page.hasMore && hits.length < limit, error: null };
    } catch (error) {
      this.deps.logger.warn('Chat search at the provider failed', { connectionId, error });
      return { hits: [], incomplete: false, error };
    }
  }

  private async current(
    { externalId, authorId: _authorId, ...hit }: RemoteChatSearchHit,
    { connectionId, shown }: RemoteChatSearch,
  ): Promise<ChatSearchHit | null> {
    const conversationId = chatConversationId(connectionId, externalId);
    const conversation = shown.get(conversationId);
    const messageId = chatMessageId(conversationId, hit.ts);
    if (conversation === undefined || this.parts.ingest.wasRemoved(messageId)) {
      return null;
    }
    const stored = await this.deps.repositories.messages.findById(messageId);
    return {
      ...hit,
      text: stored?.text ?? hit.text,
      messageId,
      conversationId,
      connectionId,
      conversationName: conversation.name,
    };
  }
}
