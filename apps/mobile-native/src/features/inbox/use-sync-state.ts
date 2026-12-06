import { useSyncProgresses } from '@relay/client/react';
import { isOffline } from '../accounts/account-problems';
import { useVisibleAccounts } from '../accounts/use-visible-accounts';

export type SyncState = 'syncing' | 'offline' | 'idle';

export const useSyncState = (): SyncState => {
  const accounts = useVisibleAccounts();
  const progresses = useSyncProgresses(accounts.map((account) => account.id));
  if (progresses.some((progress) => progress !== null && progress.phase !== 'idle')) {
    return 'syncing';
  }
  if (isOffline(accounts)) {
    return 'offline';
  }
  return 'idle';
};
