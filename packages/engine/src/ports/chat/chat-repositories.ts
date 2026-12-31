import type { ChatConnectionRepository } from './chat-connection-repository';
import type { ChatConversationRepository } from './chat-conversation-repository';
import type { ChatEmojiRepository } from './chat-emoji-repository';
import type { ChatMemberRepository } from './chat-member-repository';
import type { ChatMessageRepository } from './chat-message-repository';
import type { ChatSyncStateRepository } from './chat-sync-state-repository';
import type { ChatThreadReadRepository } from './chat-thread-read-repository';

export interface ChatRepositories {
  readonly connections: ChatConnectionRepository;
  readonly conversations: ChatConversationRepository;
  readonly messages: ChatMessageRepository;
  readonly members: ChatMemberRepository;
  readonly emoji: ChatEmojiRepository;
  readonly syncStates: ChatSyncStateRepository;
  readonly threadReads: ChatThreadReadRepository;
}
