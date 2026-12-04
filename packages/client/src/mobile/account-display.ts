import type { MailAccount } from '@relay/shared';

export const ALL_ACCOUNTS_LABEL = 'Všetky účty';

export const accountLabel = (account: MailAccount, accounts: readonly MailAccount[]): string => {
  const shared = accounts.some(
    ({ id, displayName }) => id !== account.id && displayName === account.displayName,
  );
  return shared ? `${account.displayName} (${account.email})` : account.displayName;
};
