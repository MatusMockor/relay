import type { AccountScope } from '@relay/client';
import type { SplitId, ThreadId } from '@relay/shared';
import { create } from 'zustand';
import type { ComposerSession } from '../compose/composer-session';

export type MobileTab = 'mail' | 'tasks' | 'search';
export type MailView = 'inbox' | 'reminders' | 'done' | 'archive' | 'sent';

export interface OpenedThread {
  readonly threadId: ThreadId;
  readonly origin: MobileTab;
}

interface MobileUiValues {
  readonly tab: MobileTab;
  readonly scope: AccountScope;
  readonly view: MailView;
  readonly splitId: SplitId | null;
  readonly opened: OpenedThread | null;
  readonly composer: ComposerSession | null;
}

export interface MobileUiState extends MobileUiValues {
  readonly selectTab: (tab: MobileTab) => void;
  readonly selectScope: (scope: AccountScope) => void;
  readonly selectView: (view: MailView) => void;
  readonly selectSplit: (splitId: SplitId | null) => void;
  readonly openThread: (threadId: ThreadId, origin: MobileTab) => void;
  readonly closeThread: () => void;
  readonly openComposer: (session: ComposerSession) => void;
  readonly closeComposer: () => void;
}

const INITIAL: MobileUiValues = {
  tab: 'mail',
  scope: 'all',
  view: 'inbox',
  splitId: null,
  opened: null,
  composer: null,
};

export const useMobileUi = create<MobileUiState>((set) => ({
  ...INITIAL,
  selectTab: (tab) => {
    set({ tab });
  },
  selectScope: (scope) => {
    set({ scope, splitId: null });
  },
  selectView: (view) => {
    set({ view, splitId: null });
  },
  selectSplit: (splitId) => {
    set({ splitId });
  },
  openThread: (threadId, origin) => {
    set({ opened: { threadId, origin } });
  },
  closeThread: () => {
    set({ opened: null });
  },
  openComposer: (session) => {
    set(({ composer }) => ({ composer: composer ?? session }));
  },
  closeComposer: () => {
    set({ composer: null });
  },
}));

export const resetMobileUi = (): void => {
  useMobileUi.setState(INITIAL);
};
