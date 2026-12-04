import { accountHue } from '@relay/client';
import { accountLabel } from '@relay/client/mobile';
import type { MailAccount } from '@relay/shared';

export interface RowAccount {
  readonly label: string;
  readonly color: string;
}

export const rowAccountOf = (
  account: MailAccount,
  accounts: readonly MailAccount[],
): RowAccount => ({
  label: accountLabel(account, accounts),
  color: accountHue(account.color),
});
