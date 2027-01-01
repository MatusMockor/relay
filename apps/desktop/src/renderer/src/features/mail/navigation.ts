import type { AccountScope } from '@relay/client';
import type { AgentWorkRef, ChatConversationId, ThreadId } from '@relay/shared';
import {
  agentRunFolder,
  agentsFolder,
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

const folderSelected = (state: UiState, folder: Folder): Partial<UiState> => ({
  folder,
  rightNarrow: narrowPanelIn(folder, state),
  agentRunKey: keepsRun(state.folder, folder) ? state.agentRunKey : null,
  workDocument: null,
  ...NOTHING_OPEN,
  reply: null,
  searchOpen: false,
  query: '',
  searchFilters: null,
});

export const selectFolder = (folder: Folder): void => {
  setUi((state) => folderSelected(state, folder));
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

const originOf = (folder: Folder, ref: AgentWorkRef): Folder =>
  folder.kind === 'next' || folder.kind === 'agents' ? folder : agentsFolder(ref.source);

export const openSearch = (): void => {
  setUi({ searchOpen: true, ...NOTHING_OPEN, reply: null });
};

export const closeSearch = (): void => {
  setUi({ searchOpen: false, query: '', searchFilters: null });
};

export const openAgentWork = (ref: AgentWorkRef, document: string | null = null): void => {
  setUi((state) => {
    const { folder, rightNarrow, workOrigin } = state;
    const switching = folder.kind === 'agentRun';
    return {
      ...folderSelected(state, agentRunFolder(ref)),
      workDocument: document,
      workOrigin: switching ? workOrigin : originOf(folder, ref),
      rightNarrow: switching ? rightNarrow : null,
    };
  });
};

const leaveAgentWork = (ref: AgentWorkRef): void => {
  const { workDocument, workOrigin } = useUiStore.getState();
  if (workDocument !== null) {
    setUi({ workDocument: null });
    return;
  }
  selectFolder(workOrigin ?? agentsFolder(ref.source));
};

export const goBack = (): void => {
  const { rightNarrow, searchOpen, ...open } = useUiStore.getState();
  if (openKeyOf(open) !== null) {
    backToList();
    return;
  }
  if (!searchOpen && rightNarrow !== null) {
    setUi({ rightNarrow: null });
    return;
  }
  if (!searchOpen && open.folder.kind === 'agentRun') {
    leaveAgentWork(open.folder.ref);
    return;
  }
  closeSearch();
};
