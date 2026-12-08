import type { AccountId, MailAccount } from '@relay/shared/domain';

export const probeAccount = (account: MailAccount, id: AccountId): MailAccount => ({
  ...account,
  id,
});
