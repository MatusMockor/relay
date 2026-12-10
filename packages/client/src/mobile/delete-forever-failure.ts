import { DELETION_COPY } from '@relay/shared';
import { MailClientError, UserFacingError } from '../data/errors';
import { errorCopyOf } from './error-copy';

const SHOWN = new Set<string>([
  DELETION_COPY.notHeld,
  DELETION_COPY.syncing,
  DELETION_COPY.unverifiable,
  DELETION_COPY.unsupported,
]);

export const DELETE_FOREVER_FAILED = `${DELETION_COPY.failed}. Skontroluj pripojenie a skús to znova.`;

const engineCopyOf = (error: MailClientError): string | null => {
  if (SHOWN.has(error.message)) {
    return error.message;
  }
  return error.message.startsWith(DELETION_COPY.failed) ? DELETE_FOREVER_FAILED : null;
};

export const deleteForeverFailureOf = (error: unknown): string => {
  if (error instanceof UserFacingError) {
    return error.message;
  }
  const engineCopy = error instanceof MailClientError ? engineCopyOf(error) : null;
  return engineCopy ?? `${DELETION_COPY.failed}. ${errorCopyOf(error)}`;
};
