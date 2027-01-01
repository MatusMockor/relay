import type { AccountScope } from '@relay/client';
import type { ChatConversationId, ThreadId } from '@relay/shared';
import {
  type Folder,
  folderKey,
  INBOX,
  isAccountFolder,
  isMailFolder,
  sameFolder,
} from '../../state/folders';
import { conversationKey, NOTHING_OPEN, openKeyOf } from '../../state/open-item';
import { type RightTab, setUi, type UiState, useUiStore } from '../../state/ui-store';
import { type LayoutModel, layoutOf } from '../shell/layout-model';
import { rightPanelOpened, rightPlaceOf, rightTabOpened } from '../side/right-panel-state';
import type { ListItem } from './list-items';
import { selectKey } from './selection';

const narrowPanelIn = (folder: Folder, { rightNarrow }: UiState): UiState['rightNarrow'] =>
  rightPlaceOf({ folder, openThreadId: null, openConversationId: null }) === rightNarrow
    ? rightNarrow
    : null;

const keepsRun = (from: Folder, to: Folder): boolean =>
  sameFolder(from, to) || from.kind === 'agentRun' || to.kind === 'agentRun';

export const selectFolder = (folder: Folder): void => {
  setUi((state) => ({
    folder,
    rightNarrow: narrowPanelIn(folder, state),
    agentRunKey: keepsRun(state.folder, folder) ? state.agentRunKey : null,
    ...NOTHING_OPEN,
    reply: null,
    searchOpen: false,
    query: '',
    searchFilters: null,
  }));
};

const keepsFolder = (folder: Folder): boolean =>
  folder.kind === 'unified' || (isMailFolder(folder) && !isAccountFolder(folder));

export const selectScope = (scope: AccountScope): void => {
  setUi((state) => ({
    scope,
    ...NOTHING_OPEN,
    reply: null,
    folder: keepsFolder(state.folder) ? state.folder : INBOX,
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

const layoutNow = (state: UiState): LayoutModel => layoutOf(window.innerWidth, state);

export const setRightOpen = (open: boolean): void => {
  setUi((state) => rightPanelOpened(state, layoutNow(state).narrow, open));
};

export const toggleRight = (): void => {
  setRightOpen(layoutNow(useUiStore.getState()).rightPanel === 0);
};

export const openRight = (tab: RightTab): void => {
  setUi((state) => rightTabOpened(state, layoutNow(state).narrow, tab));
};

export const showRowDetail = (): void => {
  openRight('contact');
};

export const openSearch = (): void => {
  setUi({ searchOpen: true, ...NOTHING_OPEN, reply: null });
};

export const closeSearch = (): void => {
  setUi({ searchOpen: false, query: '', searchFilters: null });
};

export const goBack = (): void => {
  const { rightNarrow, searchOpen, ...open } = useUiStore.getState();
  if (openKeyOf(open) !== null) {
    backToList();
    return;
  }
  if (searchOpen || rightNarrow === null) {
    closeSearch();
    return;
  }
  setUi({ rightNarrow: null });
};
