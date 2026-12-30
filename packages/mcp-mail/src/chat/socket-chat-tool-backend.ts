import type { ChatThreadInput, ListChatMessagesInput, SearchChatInput } from '@relay/shared/domain';
import type { SocketToolConnection } from '../socket/socket-tool-connection';
import { CHAT_SOCKET_SCHEMAS } from './chat-socket-protocol';
import type {
  ChatConversationsQuery,
  ChatConversationsResult,
  ChatMessagesResult,
  ChatSearchResult,
  ChatThreadResult,
  ChatToolBackend,
} from './chat-tool-backend';

export class SocketChatToolBackend implements ChatToolBackend {
  constructor(private readonly connection: SocketToolConnection) {}

  listConversations(query: ChatConversationsQuery): Promise<ChatConversationsResult> {
    const method = 'chat.listConversations';
    return this.connection.call(method, query, CHAT_SOCKET_SCHEMAS[method].result);
  }

  getMessages(input: ListChatMessagesInput): Promise<ChatMessagesResult | null> {
    const method = 'chat.getMessages';
    return this.connection.call(method, input, CHAT_SOCKET_SCHEMAS[method].result);
  }

  getThread(input: ChatThreadInput): Promise<ChatThreadResult | null> {
    const method = 'chat.getThread';
    return this.connection.call(method, input, CHAT_SOCKET_SCHEMAS[method].result);
  }

  search(input: SearchChatInput): Promise<ChatSearchResult> {
    const method = 'chat.search';
    return this.connection.call(method, input, CHAT_SOCKET_SCHEMAS[method].result);
  }
}
