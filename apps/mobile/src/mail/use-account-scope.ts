import { type AccountScope, primaryAccountOf } from '@relay/client';
import { useAccounts } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { useLayoutEffect } from 'react';
import { useMobileUi } from '../state/mobile-ui-store';

export interface AccountScopeModel {
  readonly accounts: readonly MailAccount[];
  readonly current: MailAccount | null;
  readonly primary: MailAccount | null;
  readonly unified: boolean;
}

const NO_ACCOUNTS: readonly MailAccount[] = [];

export const useValidScope = (): AccountScope => {
  const { data } = useAccounts();
  const scope = useMobileUi((state) => state.scope);
  const missing = data?.every((account) => account.id !== scope) === true;
  return missing ? 'all' : scope;
};

export const useAccountScope = (): AccountScopeModel => {
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const scope = useValidScope();
  return {
    accounts,
    current: accounts.find((account) => account.id === scope) ?? null,
    primary: primaryAccountOf(accounts),
    unified: scope === 'all' && accounts.length > 1,
  };
};

export const useScopeFallback = (): void => {
  const valid = useValidScope();
  const scope = useMobileUi((state) => state.scope);
  const selectScope = useMobileUi((state) => state.selectScope);
  useLayoutEffect(() => {
    if (valid === scope) {
      return;
    }
    selectScope(valid);
  }, [valid, scope, selectScope]);
};
