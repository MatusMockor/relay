import type { ThreadSummary } from '@relay/shared';
import { useCallback, useMemo } from 'react';
import { type RowAccount, rowAccountOf } from './row-account';
import { useAccountScope } from './use-account-scope';

export const useRowAccounts = (): ((thread: ThreadSummary) => RowAccount | null) => {
  const { accounts, unified } = useAccountScope();
  const shown = useMemo(
    () =>
      new Map(
        unified ? accounts.map((account) => [account.id, rowAccountOf(account, accounts)]) : [],
      ),
    [accounts, unified],
  );
  return useCallback((thread) => shown.get(thread.accountId) ?? null, [shown]);
};
