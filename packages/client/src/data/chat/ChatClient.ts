import type {
  ChatAttentionItem,
  ChatConnection,
  ChatConnectionId,
  ChatConversation,
  ChatCustomEmoji,
  ChatEvent,
  ChatFileContent,
  ChatMember,
  ChatMessage,
  ChatMessageId,
  ChatMessagePage,
  ChatMessagesAround,
  ChatMessagesAroundInput,
  ChatPermalink,
  ChatSearchAnswer,
  ChatThreadInput,
  ConnectChatInput,
  EditChatMessageInput,
  ListChatMessagesInput,
  MarkChatReadInput,
  MarkChatThreadReadInput,
  ReactToChatMessageInput,
  ReadChatFileInput,
  SearchChatInput,
  SendChatMessageInput,
  SendChatMessageResult,
  SetChatConversationVisibleInput,
  UpdateChatConnectionInput,
} from '@relay/shared';

export interface ChatConnectionClient {
  listConnections(): Promise<ChatConnection[]>;
  connect(input: ConnectChatInput): Promise<ChatConnection>;
  disconnect(connectionId: ChatConnectionId): Promise<void>;
  updateConnection(input: UpdateChatConnectionInput): Promise<ChatConnection>;
}

export interface ChatConversationClient {
  listConversations(): Promise<ChatConversation[]>;
  setConversationVisible(input: SetChatConversationVisibleInput): Promise<ChatConversation>;
  listMembers(connectionId: ChatConnectionId): Promise<ChatMember[]>;
  listEmoji(connectionId: ChatConnectionId): Promise<ChatCustomEmoji[]>;
}

export interface ChatMessageReadClient {
  listMessages(input: ListChatMessagesInput): Promise<ChatMessagePage>;
  listMessagesAround(input: ChatMessagesAroundInput): Promise<ChatMessagesAround>;
  listAttention(): Promise<ChatAttentionItem[]>;
  getThread(input: ChatThreadInput): Promise<ChatMessage[]>;
  getPermalink(messageId: ChatMessageId): Promise<ChatPermalink>;
  searchMessages(input: SearchChatInput): Promise<ChatSearchAnswer>;
  readFile(input: ReadChatFileInput): Promise<ChatFileContent>;
}

export interface ChatMessageWriteClient {
  sendMessage(input: SendChatMessageInput): Promise<SendChatMessageResult>;
  editMessage(input: EditChatMessageInput): Promise<ChatMessage>;
  removeMessage(messageId: ChatMessageId): Promise<void>;
  react(input: ReactToChatMessageInput): Promise<ChatMessage>;
  markRead(input: MarkChatReadInput): Promise<void>;
  markThreadRead(input: MarkChatThreadReadInput): Promise<void>;
}

export interface ChatClient
  extends ChatConnectionClient,
    ChatConversationClient,
    ChatMessageReadClient,
    ChatMessageWriteClient {
  subscribe(listener: (event: ChatEvent) => void): () => void;
  dispose(): void;
}
