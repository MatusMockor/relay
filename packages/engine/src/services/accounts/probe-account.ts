import type { AccountId, MailAccount } from '@relay/shared/domain';

export const probeAccount = (account: MailAccount): MailAccount => ({
  ...account,
  id: `probe_${account.id}` as AccountId,
});
