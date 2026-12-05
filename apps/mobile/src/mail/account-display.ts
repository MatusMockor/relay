import { accountHue } from '@relay/client';
import type { MailAccount } from '@relay/shared';
import type { AccountLike } from '@relay/ui';

export const accountLike = ({ displayName, color }: MailAccount): AccountLike => ({
  name: displayName,
  color: accountHue(color),
});
