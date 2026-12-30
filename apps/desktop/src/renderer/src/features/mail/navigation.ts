import type { AccountScope } from '@relay/client';
import type { ChatConversationId, ThreadId } from '@relay/shared';
import { type Folder, folderKey, INBOX, isAccountFolder, sameFolder } from '../../state/folders';
import { conversationKey, NOTHING_OPEN, openKeyOf } from '../../state/open-item';
import { type RightTab, setUi, useUiStore } from '../../state/ui-store';
import type { ListItem } from './list-items';
import { selectKey } from './selection';

export const selectFolder = (folder: Folder): void => {
  setUi((state) => ({
    folder,
    agentRunKey: sameFolder(state.folder, folder) ? state.agentRunKey : null,
    ...NOTHING_OPEN,
    reply: null,
    searchOpen: false,
    query: '',
    searchFilters: null,
  }));
};

export const selectScope = (scope: AccountScope): void => {
  setUi((state) => ({
    scope,
    ...NOTHING_OPEN,
    reply: null,
    folder: isAccountFolder(state.folder) ? INBOX : state.folder,
  }));
};

export const openThread = (threadId: ThreadId): void => {
  setUi((state) => ({
    openThreadId: threadId,
    openConversationId: null,
    reply: state.reply?.threadId === threadId ? state.reply : null,
    selected: { ...state.selected, [folderKey(state.folder)]: threadId },
  }));
};

export const openConversation = (conversationId: ChatConversationId): void => {
  setUi((state) => ({
    openThreadId: null,
    openConversationId: conversationId,
    reply: null,
    selected: { ...state.selected, [folderKey(state.folder)]: conversationKey(conversationId) },
  }));
};

export const openListItem = (item: ListItem | null | undefined): boolean => {
  if (item?.kind === 'thread') {
    openThread(item.thread.id);
    return true;
  }
  if (item?.kind === 'conversation') {
    openConversation(item.conversation.id);
    return true;
  }
  return false;
};

export const backToList = (): void => {
  setUi({ ...NOTHING_OPEN, reply: null });
};

export const moveSelection = (items: readonly ListItem[], delta: number): ListItem | null => {
  if (items.length === 0) {
    return null;
  }
  const state = useUiStore.getState();
  const anchor = openKeyOf(state) ?? state.selected[folderKey(state.folder)] ?? items[0]?.key;
  const index = Math.max(
    0,
    items.findIndex((item) => item.key === anchor),
  );
  const next = items[Math.max(0, Math.min(items.length - 1, index + delta))] ?? null;
  if (next !== null) {
    selectKey(next.key);
  }
  return next;
};

export const toggleLeft = (visible: boolean): void => {
  setUi({ leftUser: !visible });
};

export const toggleRight = (): void => {
  setUi((state) => ({ rightOpen: !state.rightOpen }));
};

export const openRight = (tab: RightTab): void => {
  setUi({ rightOpen: true, rightTab: tab });
};

export const openSearch = (): void => {
  setUi({ searchOpen: true, ...NOTHING_OPEN, reply: null });
};

export const closeSearch = (): void => {
  setUi({ searchOpen: false, query: '', searchFilters: null });
};

export const goBack = (): void => {
  if (openKeyOf(useUiStore.getState()) !== null) {
    backToList();
    return;
  }
  closeSearch();
};
