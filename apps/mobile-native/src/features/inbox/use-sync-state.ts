import { useAccounts, useSyncProgresses } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { isOffline } from '../accounts/account-problems';

export type SyncState = 'syncing' | 'offline' | 'idle';

const NO_ACCOUNTS: readonly MailAccount[] = [];

export const useSyncState = (): SyncState => {
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const progresses = useSyncProgresses(accounts.map((account) => account.id));
  if (progresses.some((progress) => progress !== null && progress.phase !== 'idle')) {
    return 'syncing';
  }
  if (isOffline(accounts)) {
    return 'offline';
  }
  return 'idle';
};
