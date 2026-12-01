import { accountHue } from '@relay/client';
import type { MailAccount } from '@relay/shared';
import type { AccountLike } from '@relay/ui';

export const ALL_ACCOUNTS_LABEL = 'Všetky účty';

export const accountLike = ({ displayName, color }: MailAccount): AccountLike => ({
  name: displayName,
  color: accountHue(color),
});

export const accountLabel = (account: MailAccount, accounts: readonly MailAccount[]): string => {
  const shared = accounts.some(
    ({ id, displayName }) => id !== account.id && displayName === account.displayName,
  );
  return shared ? `${account.displayName} (${account.email})` : account.displayName;
};
