import type { MailAccount } from '@relay/shared/domain';
import { ProviderError } from '../../errors';

export const ensureReplacementActive = (
  account: MailAccount,
  signal: AbortSignal | undefined,
): void => {
  if (signal?.aborted === true) {
    throw new ProviderError(`Replacing the credentials of ${account.email} was cancelled`);
  }
};
