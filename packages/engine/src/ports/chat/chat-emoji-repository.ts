import type { ChatConnectionId, ChatCustomEmoji } from '@relay/shared/domain';

export interface ChatEmojiRepository {
  listByConnection(connectionId: ChatConnectionId): Promise<ChatCustomEmoji[]>;
  replaceAll(connectionId: ChatConnectionId, emoji: readonly ChatCustomEmoji[]): Promise<void>;
}
