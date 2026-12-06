import { senderIn } from '@relay/client/mobile';
import type { SendIdentity } from '@relay/client/react';
import { type AccountId, type MailAccount, messageIdHeaderFor } from '@relay/shared';

const FALLBACK_SENDER = 'ja@relay.local';

const fillRandom = (bytes: Uint8Array): void => {
  crypto.getRandomValues(bytes);
};

export const sendIdentityOf = (
  accounts: readonly MailAccount[] | undefined,
  accountId: AccountId,
): SendIdentity => {
  const sender = senderIn(accounts ?? [], accountId);
  return { messageIdHeader: messageIdHeaderFor(sender?.email ?? FALLBACK_SENDER, fillRandom) };
};
