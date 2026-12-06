import type { AccountScope } from '@relay/client';
import type { ComposerSession, MailView } from '@relay/client/mobile';
import type { SplitId, ThreadId } from '@relay/shared';
import { create } from 'zustand';

export type MobileTab = 'mail' | 'tasks' | 'search';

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
  readonly composerMaybeSent: boolean;
}

export interface MobileUiState extends MobileUiValues {
  readonly selectTab: (tab: MobileTab) => void;
  readonly selectScope: (scope: AccountScope) => void;
  readonly selectView: (view: MailView) => void;
  readonly selectSplit: (splitId: SplitId | null) => void;
  readonly openThread: (threadId: ThreadId, origin: MobileTab) => void;
  readonly closeThread: () => void;
  readonly openComposer: (session: ComposerSession, maybeSent?: boolean) => void;
  readonly closeComposer: () => void;
}

const INITIAL: MobileUiValues = {
  tab: 'mail',
  scope: 'all',
  view: 'inbox',
  splitId: null,
  opened: null,
  composer: null,
  composerMaybeSent: false,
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
  openComposer: (session, maybeSent = false) => {
    set((state) =>
      state.composer === null ? { composer: session, composerMaybeSent: maybeSent } : state,
    );
  },
  closeComposer: () => {
    set({ composer: null, composerMaybeSent: false });
  },
}));

export const resetMobileUi = (): void => {
  useMobileUi.setState(INITIAL);
};
