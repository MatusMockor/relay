import type { ConversationOpenTarget } from '@relay/shared';
import { chatConversationFolder } from '../../state/folders';
import { NOTHING_OPEN } from '../../state/open-item';
import { setUi, type UiState, useUiStore } from '../../state/ui-store';
import { appHistory } from '../history/app-history';
import { requestThread } from '../messenger/state/thread-request-store';

const shows = (state: UiState, conversationId: ConversationOpenTarget['conversationId']) => {
  if (state.openThreadId !== null) {
    return false;
  }
  if (state.openConversationId !== null) {
    return state.openConversationId === conversationId;
  }
  return state.folder.kind === 'chatConversation' && state.folder.conversationId === conversationId;
};

export const openNotifiedConversation = (
  { conversationId, threadTs }: ConversationOpenTarget,
  extra: Partial<UiState>,
): void => {
  requestThread(threadTs === null ? null : { conversationId, threadTs });
  if (shows(useUiStore.getState(), conversationId)) {
    setUi(extra);
    return;
  }
  appHistory.visit(() => {
    setUi({
      ...extra,
      ...NOTHING_OPEN,
      folder: chatConversationFolder(conversationId),
      reply: null,
      searchOpen: false,
      query: '',
      searchFilters: null,
    });
  });
};
