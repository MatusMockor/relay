import { classifyConnectionError, type ConnectionProblemKind } from '@relay/client/accounts';
import type { MailAccount } from '@relay/shared';

export type AccountProblemKind = 'login' | 'sync';

export interface AccountProblem {
  readonly account: MailAccount;
  readonly kind: AccountProblemKind;
}

const MISSING_CREDENTIALS = /^No credentials stored for account /;

const failureKindOf = (account: MailAccount): ConnectionProblemKind | null => {
  if (account.status !== 'error') {
    return null;
  }
  const lastError = account.lastError ?? '';
  if (MISSING_CREDENTIALS.test(lastError)) {
    return 'login';
  }
  const problems = classifyConnectionError(new Error(lastError), account.settings);
  if (problems.some((problem) => problem.kind === 'login')) {
    return 'login';
  }
  return problems[0]?.kind ?? 'other';
};

export const repairsPassword = (account: MailAccount): boolean => account.provider === 'imap';

export const isOffline = (accounts: readonly MailAccount[]): boolean =>
  accounts.length > 0 && accounts.every((account) => failureKindOf(account) === 'unreachable');

export const accountProblemsOf = (accounts: readonly MailAccount[]): readonly AccountProblem[] => {
  if (isOffline(accounts)) {
    return [];
  }
  return accounts.flatMap((account): AccountProblem[] => {
    const kind = failureKindOf(account);
    if (kind === null) {
      return [];
    }
    return [{ account, kind: kind === 'login' ? 'login' : 'sync' }];
  });
};
