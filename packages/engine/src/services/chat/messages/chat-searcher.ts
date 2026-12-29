import {
  type ChatConnectionId,
  type ChatConversation,
  chatConversationId,
  type ChatConversationId,
  type ChatMessageId,
  chatMessageId,
  type ChatSearchHit,
  compareChatTs,
  isChatConversationShown,
  MAX_CHAT_PAGE_SIZE,
  parseChatConversationId,
  type SearchChatInput,
} from '@relay/shared/domain';
import type { ChatConnectionRecord, ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps, ChatSearchPlace } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';

type ConversationsById = ReadonlyMap<ChatConversationId, ChatConversation>;

interface SearchArea {
  readonly connections: readonly ChatConnectionRecord[];
  readonly shown: ConversationsById;
  readonly within: ChatConversation | null;
}

interface RemoteOutcome {
  readonly hits: ChatSearchHit[];
  readonly error: unknown;
}

const localHit = (message: ChatMessageRecord, conversation: ChatConversation): ChatSearchHit => ({
  messageId: message.id,
  conversationId: message.conversationId,
  connectionId: conversation.connectionId,
  conversationName: conversation.name,
  ts: message.ts,
  threadTs: message.threadTs,
  authorName: message.authorName,
  sentAt: message.sentAt,
  text: message.text,
  permalink: null,
});

const placeOf = (conversation: ChatConversation | null): ChatSearchPlace | null => {
  if (conversation === null) {
    return null;
  }
  const { id, kind, name, memberId } = conversation;
  return { externalId: parseChatConversationId(id).externalId, kind, name, memberId };
};

export class ChatSearcher {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'logger'>,
    private readonly gateway: ChatGateway,
  ) {}

  async search(input: SearchChatInput): Promise<ChatSearchHit[]> {
    const area = await this.areaOf(input);
    const local = input.source === 'provider' ? [] : await this.searchLocally(input, area);
    const remote = input.source === 'stored' ? [] : area.connections;
    const outcomes = await Promise.all(
      remote.map((connection) => this.searchRemotely(input, connection.id, area)),
    );
    const hits = new Map<ChatMessageId, ChatSearchHit>();
    [...local, ...outcomes.flatMap((outcome) => outcome.hits)].forEach((hit) => {
      hits.set(hit.messageId, hit);
    });
    const failed = outcomes.filter(({ error }) => error !== null);
    if (hits.size === 0 && failed.length > 0 && failed.length === outcomes.length) {
      throw failed[0]?.error;
    }
    return [...hits.values()]
      .sort((left, right) => compareChatTs(right.ts, left.ts))
      .slice(0, input.limit);
  }

  private async areaOf({ connectionId, conversationId }: SearchChatInput): Promise<SearchArea> {
    if (conversationId === undefined) {
      const connections = await this.connectionsOf(connectionId);
      return { connections, shown: await this.shownConversations(connections), within: null };
    }
    const connections = await this.connectionsOf(
      parseChatConversationId(conversationId).connectionId,
    );
    const shown = await this.shownConversations(connections);
    const within = shown.get(conversationId) ?? null;
    return within === null
      ? { connections: [], shown: new Map(), within }
      : { connections, shown: new Map([[conversationId, within]]), within };
  }

  private async connectionsOf(id: ChatConnectionId | null): Promise<ChatConnectionRecord[]> {
    if (id !== null) {
      return [await this.gateway.connection(id)];
    }
    return this.deps.repositories.connections.list();
  }

  private async shownConversations(
    connections: readonly ChatConnectionRecord[],
  ): Promise<ConversationsById> {
    const shown = new Map<ChatConversationId, ChatConversation>();
    for (const connection of connections) {
      const listed = await this.deps.repositories.conversations.listByConnection(connection.id);
      listed
        .filter((conversation) => isChatConversationShown(connection, conversation))
        .forEach((conversation) => shown.set(conversation.id, conversation));
    }
    return shown;
  }

  private async searchLocally(
    { query }: SearchChatInput,
    { connections, shown, within }: SearchArea,
  ): Promise<ChatSearchHit[]> {
    const messages = await this.deps.repositories.messages.search({
      text: query,
      connectionIds: connections.map(({ id }) => id),
      conversationId: within?.id ?? null,
      limit: MAX_CHAT_PAGE_SIZE,
    });
    return messages.flatMap((message) => {
      const conversation = shown.get(message.conversationId);
      return conversation === undefined ? [] : [localHit(message, conversation)];
    });
  }

  private async searchRemotely(
    { query }: SearchChatInput,
    connectionId: ChatConnectionId,
    { shown, within }: SearchArea,
  ): Promise<RemoteOutcome> {
    try {
      const found = await this.gateway.call(connectionId, (provider, access) =>
        provider.search(access, { query, within: placeOf(within), limit: MAX_CHAT_PAGE_SIZE }),
      );
      const hits = found.flatMap(({ externalId, authorId: _authorId, ...hit }) => {
        const conversationId = chatConversationId(connectionId, externalId);
        const conversation = shown.get(conversationId);
        if (conversation === undefined) {
          return [];
        }
        const messageId = chatMessageId(conversationId, hit.ts);
        const conversationName = conversation.name;
        return [{ ...hit, messageId, conversationId, connectionId, conversationName }];
      });
      return { hits, error: null };
    } catch (error) {
      this.deps.logger.warn('Chat search at the provider failed', { connectionId, error });
      return { hits: [], error };
    }
  }
}
