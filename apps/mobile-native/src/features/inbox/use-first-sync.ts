import type { ThreadListParams } from '@relay/client';
import { useSyncProgresses, useThreadList } from '@relay/client/react';
import { useVisibleAccounts } from '../accounts/use-visible-accounts';
import { useVisibleThreadPage } from '../accounts/use-visible-threads';
import { type FirstSync, firstSyncOf } from './first-sync';
import { useInboxScope } from './use-inbox-scope';

export const useFirstSync = (): FirstSync | null => {
  const accounts = useVisibleAccounts();
  const scope = useInboxScope((state) => state.scope);
  const current = accounts.find((account) => account.id === scope);
  const scoped = current === undefined ? accounts : [current];
  const progresses = useSyncProgresses(scoped.map((account) => account.id));
  return firstSyncOf(scoped, progresses);
};

export const useFirstSyncShown = (params: ThreadListParams): boolean => {
  const firstSync = useFirstSync();
  const list = useThreadList(params);
  const page = useVisibleThreadPage(list.isPlaceholderData ? undefined : list.data);
  return firstSync !== null && page?.items.length === 0;
};
