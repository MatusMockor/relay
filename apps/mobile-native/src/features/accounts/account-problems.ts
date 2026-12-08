import {
  classifyConnectionError,
  type ConnectionProblem,
  type ConnectionProblemKind,
} from '@relay/client/accounts';
import type { MailAccount } from '@relay/shared';

export type AccountProblemKind = 'login' | 'configuration' | 'sync';

export type AccountFailureKind = ConnectionProblemKind | 'configuration';

export type LoginRepair = 'password' | 'google';

export interface AccountProblem {
  readonly account: MailAccount;
  readonly kind: AccountProblemKind;
}

const MISSING_CREDENTIALS = /^No credentials stored for account /;
const GOOGLE_TOKEN_FAILURE = /Google token request failed: (\w+)/;
const CONFIGURATION_REASONS = new Set(['invalid_client', 'unauthorized_client']);
const TRANSIENT_REASONS = new Set(['ENETUNREACH', 'ETIMEDOUT', 'redirect']);

const tokenReasonOf = (lastError: string): string | null =>
  GOOGLE_TOKEN_FAILURE.exec(lastError)?.[1] ?? null;

const rejectsLogin = (
  account: MailAccount,
  tokenReason: string | null,
  problems: readonly ConnectionProblem[],
): boolean =>
  MISSING_CREDENTIALS.test(account.lastError ?? '') ||
  (tokenReason === 'invalid_grant' && account.provider === 'gmail') ||
  problems.some((problem) => problem.kind === 'login');

export const failureKindOf = (account: MailAccount): AccountFailureKind | null => {
  if (account.status !== 'error') {
    return null;
  }
  const lastError = account.lastError ?? '';
  const tokenReason = tokenReasonOf(lastError);
  if (tokenReason !== null && CONFIGURATION_REASONS.has(tokenReason)) {
    return 'configuration';
  }
  const problems = classifyConnectionError(new Error(lastError), account.settings);
  if (rejectsLogin(account, tokenReason, problems)) {
    return 'login';
  }
  if (tokenReason !== null && TRANSIENT_REASONS.has(tokenReason)) {
    return 'unreachable';
  }
  return problems[0]?.kind ?? 'other';
};

export const loginRepairOf = (account: MailAccount): LoginRepair | null => {
  if (account.provider === 'imap') {
    return 'password';
  }
  return account.provider === 'gmail' ? 'google' : null;
};

const problemKindOf = (kind: AccountFailureKind): AccountProblemKind => {
  if (kind === 'login' || kind === 'configuration') {
    return kind;
  }
  return 'sync';
};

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
    return [{ account, kind: problemKindOf(kind) }];
  });
};
