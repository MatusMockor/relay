import type { ChatConnectionId, ChatConversationId } from '@relay/shared/domain';

export interface ChatSessionControl {
  restart(connectionId: ChatConnectionId): void;
  refresh(connectionId: ChatConnectionId): void;
  opened(conversationId: ChatConversationId): void;
  stop(connectionId: ChatConnectionId): Promise<void>;
}

export const NO_CHAT_SESSIONS: ChatSessionControl = {
  restart: () => undefined,
  refresh: () => undefined,
  opened: () => undefined,
  stop: () => Promise.resolve(),
};
