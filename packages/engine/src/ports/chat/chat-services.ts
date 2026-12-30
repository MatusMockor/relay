import type {
  ChatAttentionItem,
  ChatConnection,
  ChatConnectionIdInput,
  ChatConnectionRefInput,
  ChatConversation,
  ChatCustomEmoji,
  ChatFileContent,
  ChatMember,
  ChatMessage,
  ChatMessagePage,
  ChatMessageRefInput,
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
} from '@relay/shared/domain';

export interface ChatConnectionService {
  list(): Promise<ChatConnection[]>;
  connect(input: ConnectChatInput): Promise<ChatConnection>;
  disconnect(input: ChatConnectionIdInput): Promise<void>;
  update(input: UpdateChatConnectionInput): Promise<ChatConnection>;
}

export interface ChatConversationService {
  list(): Promise<ChatConversation[]>;
  setVisible(input: SetChatConversationVisibleInput): Promise<ChatConversation>;
}

export interface ChatMessageReader {
  list(input: ListChatMessagesInput): Promise<ChatMessagePage>;
  around(input: ChatMessagesAroundInput): Promise<ChatMessagesAround>;
  attention(): Promise<ChatAttentionItem[]>;
  thread(input: ChatThreadInput): Promise<ChatMessage[]>;
  search(input: SearchChatInput): Promise<ChatSearchAnswer>;
  permalink(input: ChatMessageRefInput): Promise<ChatPermalink>;
}

export interface ChatMessageWriter {
  send(input: SendChatMessageInput): Promise<SendChatMessageResult>;
  edit(input: EditChatMessageInput): Promise<ChatMessage>;
  remove(input: ChatMessageRefInput): Promise<void>;
  react(input: ReactToChatMessageInput): Promise<ChatMessage>;
  markRead(input: MarkChatReadInput): Promise<void>;
  markThreadRead(input: MarkChatThreadReadInput): Promise<void>;
}

export interface ChatMessageService extends ChatMessageReader, ChatMessageWriter {}

export interface ChatMemberService {
  list(input: ChatConnectionRefInput): Promise<ChatMember[]>;
}

export interface ChatEmojiService {
  list(input: ChatConnectionRefInput): Promise<ChatCustomEmoji[]>;
}

export interface ChatFileService {
  read(input: ReadChatFileInput): Promise<ChatFileContent>;
}

export interface ChatServices {
  readonly connections: ChatConnectionService;
  readonly conversations: ChatConversationService;
  readonly messages: ChatMessageService;
  readonly members: ChatMemberService;
  readonly emoji: ChatEmojiService;
  readonly files: ChatFileService;
}
