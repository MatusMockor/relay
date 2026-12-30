import type {
  ChatConnection,
  ChatConnectionId,
  ChatConversation,
  ChatMessage,
  ChatMessagePage,
  ChatSearchHit,
  ChatThreadInput,
  ListChatMessagesInput,
  SearchChatInput,
} from '@relay/shared/domain';

export interface ChatConversationsQuery {
  readonly connectionId: ChatConnectionId | null;
  readonly name: string | null;
  readonly unreadOnly: boolean;
  readonly limit: number;
}

export type ChatWorkspace = Pick<ChatConnection, 'id' | 'workspaceName'>;

export interface ChatConversationsResult {
  readonly workspaces: readonly ChatWorkspace[];
  readonly conversations: readonly ChatConversation[];
  readonly truncated: boolean;
}

export interface ChatMessagesResult extends ChatMessagePage {
  readonly conversation: ChatConversation;
}

export interface ChatThreadResult {
  readonly conversation: ChatConversation;
  readonly messages: readonly ChatMessage[];
}

export interface ChatSearchResult {
  readonly hits: readonly ChatSearchHit[];
  readonly incomplete: boolean;
  readonly unavailableConnectionIds: readonly ChatConnectionId[];
}

export interface ChatToolBackend {
  listConversations(query: ChatConversationsQuery): Promise<ChatConversationsResult>;
  getMessages(input: ListChatMessagesInput): Promise<ChatMessagesResult | null>;
  getThread(input: ChatThreadInput): Promise<ChatThreadResult | null>;
  search(input: SearchChatInput): Promise<ChatSearchResult>;
}
