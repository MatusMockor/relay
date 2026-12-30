import type { ConversationOpenTarget } from '@relay/shared';
import type { UiState } from '../../state/ui-store';
import { requestConversation } from '../messenger/state/conversation-request-store';
import { visitConversation } from './show-conversation';

export const openNotifiedConversation = (
  { conversationId, threadTs }: ConversationOpenTarget,
  extra: Partial<UiState>,
): void => {
  requestConversation(threadTs === null ? null : { conversationId, threadTs, messageTs: null });
  visitConversation(conversationId, extra);
};
