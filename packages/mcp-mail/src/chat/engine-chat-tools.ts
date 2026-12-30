import type { ChatServices } from '@relay/engine';
import type {
  ChatConnectionId,
  ChatConversation,
  ChatSearchAnswer,
  ChatSearchHit,
  ChatThreadInput,
  ListChatMessagesInput,
  SearchChatInput,
} from '@relay/shared/domain';
import {
  ChatToolAccess,
  type ChatDirectoryServices,
  type ChatToolEnabled,
  type ReadableChat,
} from './chat-tool-access';
import type {
  ChatConversationsQuery,
  ChatConversationsResult,
  ChatMessagesResult,
  ChatSearchResult,
  ChatThreadResult,
  ChatToolBackend,
} from './chat-tool-backend';

export interface ChatToolServices extends ChatDirectoryServices {
  readonly messages: Pick<ChatServices['messages'], 'list' | 'thread' | 'search'>;
}

interface ConnectionSearch {
  readonly connectionId: ChatConnectionId;
  readonly answer: ChatSearchAnswer | null;
}

const latestFirst = (left: ChatConversation, right: ChatConversation): number =>
  (right.latest?.sentAt ?? '').localeCompare(left.latest?.sentAt ?? '');

const newestFirst = (left: ChatSearchHit, right: ChatSearchHit): number =>
  right.sentAt.localeCompare(left.sentAt);

const matchesName = (conversation: ChatConversation, name: string | null): boolean =>
  name === null || conversation.name.toLowerCase().includes(name.toLowerCase());

export class EngineChatToolBackend implements ChatToolBackend {
  private readonly access: ChatToolAccess;

  constructor(
    private readonly services: ChatToolServices,
    enabled: ChatToolEnabled,
  ) {
    this.access = new ChatToolAccess(services, enabled);
  }

  async listConversations(query: ChatConversationsQuery): Promise<ChatConversationsResult> {
    const readable = await this.access.readable();
    const matching = [...readable.conversations.values()]
      .filter(
        (conversation) =>
          query.connectionId === null || conversation.connectionId === query.connectionId,
      )
      .filter((conversation) => matchesName(conversation, query.name))
      .filter((conversation) => !query.unreadOnly || conversation.unreadCount > 0)
      .sort(latestFirst);
    return {
      workspaces: [...readable.connections.values()].map(({ id, workspaceName }) => ({
        id,
        workspaceName,
      })),
      conversations: matching.slice(0, query.limit),
      truncated: matching.length > query.limit,
    };
  }

  async getMessages(input: ListChatMessagesInput): Promise<ChatMessagesResult | null> {
    const conversation = (await this.access.readable()).conversations.get(input.conversationId);
    if (conversation === undefined) {
      return null;
    }
    return { conversation, ...(await this.services.messages.list(input)) };
  }

  async getThread(input: ChatThreadInput): Promise<ChatThreadResult | null> {
    const conversation = (await this.access.readable()).conversations.get(input.conversationId);
    if (conversation === undefined) {
      return null;
    }
    return { conversation, messages: await this.services.messages.thread(input) };
  }

  async search(input: SearchChatInput): Promise<ChatSearchResult> {
    const readable = await this.access.readable();
    const targets = searchedConnections(readable, input);
    const outcomes = await Promise.all(
      targets.map((connectionId) => this.searchConnection(input, connectionId)),
    );
    return {
      hits: outcomes
        .flatMap(({ answer }) => answer?.hits ?? [])
        .filter((hit) => isReadableHit(readable, hit))
        .sort(newestFirst)
        .slice(0, input.limit),
      incomplete: outcomes.some(({ answer }) => answer?.incomplete === true),
      unavailableConnectionIds: outcomes
        .filter(({ answer }) => answer === null)
        .map(({ connectionId }) => connectionId),
    };
  }

  private async searchConnection(
    input: SearchChatInput,
    connectionId: ChatConnectionId,
  ): Promise<ConnectionSearch> {
    const answer = await this.services.messages
      .search({ ...input, connectionId })
      .catch(() => null);
    return { connectionId, answer };
  }
}

const searchedConnections = (
  { connections, conversations }: ReadableChat,
  { connectionId, conversationId }: SearchChatInput,
): readonly ChatConnectionId[] => {
  const wanted = [...connections.keys()].filter(
    (id) => connectionId === null || id === connectionId,
  );
  if (conversationId === undefined) {
    return wanted;
  }
  const conversation = conversations.get(conversationId);
  return wanted.filter((id) => id === conversation?.connectionId);
};

const isReadableHit = (readable: ReadableChat, hit: ChatSearchHit): boolean =>
  readable.conversations.get(hit.conversationId)?.connectionId === hit.connectionId;

export const engineChatToolBackend = (
  services: ChatToolServices,
  enabled: ChatToolEnabled,
): ChatToolBackend => new EngineChatToolBackend(services, enabled);
