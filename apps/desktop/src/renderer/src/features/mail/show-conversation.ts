import { type ChatConversationId, parseChatConversationId } from '@relay/shared';
import { chatConversationFolder, type Folder } from '../../state/folders';
import { NOTHING_OPEN } from '../../state/open-item';
import { setUi, type UiState, useUiStore } from '../../state/ui-store';
import { appHistory } from '../history/app-history';
import { openConversation } from './navigation';

const shows = (state: UiState, conversationId: ChatConversationId): boolean => {
  if (state.openThreadId !== null) {
    return false;
  }
  if (state.openConversationId !== null) {
    return state.openConversationId === conversationId;
  }
  return state.folder.kind === 'chatConversation' && state.folder.conversationId === conversationId;
};

const lists = (folder: Folder, conversationId: ChatConversationId): boolean =>
  folder.kind === 'unified' ||
  (folder.kind === 'chatWorkspace' &&
    folder.connectionId === parseChatConversationId(conversationId).connectionId);

export const visitConversation = (
  conversationId: ChatConversationId,
  extra: Partial<UiState>,
): void => {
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

export const showConversation = (conversationId: ChatConversationId): void => {
  const state = useUiStore.getState();
  if (!shows(state, conversationId) && lists(state.folder, conversationId)) {
    openConversation(conversationId);
    return;
  }
  visitConversation(conversationId, {});
};
