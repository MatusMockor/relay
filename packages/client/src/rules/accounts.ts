import { type AccountId, type MailAccount, oldestAccount } from '@relay/shared';

export type AccountScope = AccountId | 'all';

export const primaryAccountOf = (accounts: readonly MailAccount[]): MailAccount | null =>
  accounts.find((account) => account.isPrimary) ?? oldestAccount(accounts) ?? null;
