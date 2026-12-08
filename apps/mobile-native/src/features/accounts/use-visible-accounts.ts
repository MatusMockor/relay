import { useAccounts } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import { useMemo, useSyncExternalStore } from 'react';
import { useRemovalLog } from './removal-log';

const NO_ACCOUNTS: readonly MailAccount[] = [];

export const withoutRemoved = (
  accounts: readonly MailAccount[],
  removed: ReadonlySet<AccountId>,
): readonly MailAccount[] =>
  removed.size === 0 ? accounts : accounts.filter(({ id }) => !removed.has(id));

export const useRemovedAccounts = (): ReadonlySet<AccountId> => {
  const log = useRemovalLog();
  return useSyncExternalStore(log.subscribe, log.removedInSession);
};

export const useVisibleAccounts = (): readonly MailAccount[] => {
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const removed = useRemovedAccounts();
  return useMemo(() => withoutRemoved(accounts, removed), [accounts, removed]);
};
