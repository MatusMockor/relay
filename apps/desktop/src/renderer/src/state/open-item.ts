import type { ChatConversationId } from '@relay/shared';
import type { UiState } from './ui-store';

export const conversationKey = (conversationId: ChatConversationId): string =>
  `chat:${conversationId}`;

export const openKeyOf = (
  state: Pick<UiState, 'openThreadId' | 'openConversationId'>,
): string | null => {
  if (state.openThreadId !== null) {
    return state.openThreadId;
  }
  return state.openConversationId === null ? null : conversationKey(state.openConversationId);
};

export const NOTHING_OPEN = { openThreadId: null, openConversationId: null } as const;
