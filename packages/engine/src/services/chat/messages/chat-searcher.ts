import {
  type ChatConnectionId,
  type ChatConversation,
  type ChatConversationId,
  type ChatMessageId,
  type ChatSearchAnswer,
  type ChatSearchHit,
  compareChatTs,
  isChatConversationShown,
  isChatSearchAreaValid,
  MAX_CHAT_PAGE_SIZE,
  parseChatConversationId,
  type SearchChatInput,
} from '@relay/shared/domain';
import { ValidationError } from '../../../errors';
import type { ChatConnectionRecord, ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { CHAT_FOREIGN_PLACE_MESSAGE } from '../shared/chat-failures';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatRemoteSearcher } from './chat-remote-searcher';

type ConversationsById = ReadonlyMap<ChatConversationId, ChatConversation>;

interface SearchArea {
  readonly connections: readonly ChatConnectionRecord[];
  readonly shown: ConversationsById;
  readonly within: ChatConversation | null;
}

export interface ChatSearcherParts {
  readonly gateway: ChatGateway;
  readonly remote: ChatRemoteSearcher;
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

export class ChatSearcher {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories'>,
    private readonly parts: ChatSearcherParts,
  ) {}

  async search(input: SearchChatInput): Promise<ChatSearchAnswer> {
    if (!isChatSearchAreaValid(input)) {
      throw new ValidationError(CHAT_FOREIGN_PLACE_MESSAGE);
    }
    const area = await this.areaOf(input);
    const local = input.source === 'provider' ? [] : await this.searchLocally(input, area);
    const remote = input.source === 'stored' ? [] : area.connections;
    const outcomes = await Promise.all(
      remote.map(({ id: connectionId }) =>
        this.parts.remote.search({ ...area, ...input, connectionId }),
      ),
    );
    const hits = new Map<ChatMessageId, ChatSearchHit>();
    [...local, ...outcomes.flatMap((outcome) => outcome.hits)].forEach((hit) => {
      hits.set(hit.messageId, hit);
    });
    const failed = outcomes.filter(({ error }) => error !== null);
    if (hits.size === 0 && failed.length > 0 && failed.length === outcomes.length) {
      throw failed[0]?.error;
    }
    return {
      hits: [...hits.values()]
        .sort((left, right) => compareChatTs(right.ts, left.ts))
        .slice(0, input.limit),
      incomplete: outcomes.some(({ incomplete }) => incomplete),
    };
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
      return [await this.parts.gateway.connection(id)];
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
}
