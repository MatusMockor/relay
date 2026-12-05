import type { AccountScope } from '@relay/client';
import { useAccounts } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { useInboxScope } from './use-inbox-scope';

export interface AccountScopeModel {
  readonly accounts: readonly MailAccount[];
  readonly scope: AccountScope;
  readonly current: MailAccount | null;
  readonly unified: boolean;
}

const NO_ACCOUNTS: readonly MailAccount[] = [];

export const useAccountScope = (): AccountScopeModel => {
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const selected = useInboxScope((state) => state.scope);
  const current = accounts.find((account) => account.id === selected) ?? null;
  const scope = current === null ? 'all' : current.id;
  return { accounts, scope, current, unified: scope === 'all' && accounts.length > 1 };
};
