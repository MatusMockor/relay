import type { AccountScope } from '@relay/client';
import type { MailView } from '@relay/client/mobile';
import type { AccountId } from '@relay/shared';
import { create } from 'zustand';

interface InboxScopeValues {
  readonly view: MailView;
  readonly scope: AccountScope;
}

export interface InboxScopeState extends InboxScopeValues {
  readonly selectView: (view: MailView) => void;
  readonly selectScope: (scope: AccountScope) => void;
}

const INITIAL: InboxScopeValues = { view: 'inbox', scope: 'all' };

export const useInboxScope = create<InboxScopeState>((set) => ({
  ...INITIAL,
  selectView: (view) => {
    set({ view });
  },
  selectScope: (scope) => {
    set({ scope });
  },
}));

export const resetInboxScope = (): void => {
  useInboxScope.setState(INITIAL);
};

export const resetScopeIfRemoved = (accountId: AccountId): void => {
  if (useInboxScope.getState().scope !== accountId) {
    return;
  }
  useInboxScope.setState({ scope: 'all' });
};
