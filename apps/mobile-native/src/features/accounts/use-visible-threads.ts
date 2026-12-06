import type { AccountId, ThreadPage } from '@relay/shared';
import { useMemo } from 'react';
import { useRemovedAccounts } from './use-visible-accounts';

interface OfAccount {
  readonly accountId: AccountId;
}

export const withoutRemovedItems = <Item extends OfAccount>(
  items: readonly Item[],
  removed: ReadonlySet<AccountId>,
): readonly Item[] =>
  removed.size === 0 ? items : items.filter(({ accountId }) => !removed.has(accountId));

export const useVisibleThreads = <Item extends OfAccount>(
  items: readonly Item[],
): readonly Item[] => {
  const removed = useRemovedAccounts();
  return useMemo(() => withoutRemovedItems(items, removed), [items, removed]);
};

export const useVisibleThreadPage = (page: ThreadPage | undefined): ThreadPage | undefined => {
  const removed = useRemovedAccounts();
  return useMemo(() => {
    if (page === undefined || removed.size === 0) {
      return page;
    }
    return { ...page, items: page.items.filter(({ accountId }) => !removed.has(accountId)) };
  }, [page, removed]);
};
