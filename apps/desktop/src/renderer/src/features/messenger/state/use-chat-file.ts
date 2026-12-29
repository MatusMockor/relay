import type { ChatFileContent, ChatMessageId } from '@relay/shared';

export interface ChatFileState {
  readonly content: ChatFileContent | null;
  readonly failed: boolean;
}

export const useChatFile = (_messageId: ChatMessageId, _fileId: string): ChatFileState => ({
  content: null,
  failed: false,
});
