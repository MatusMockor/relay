import { ForbiddenError, UidValidityChangedError } from '@relay/engine';
import { GoogleTokenRejectedError } from '../auth/google/google-token-endpoint';
import { isAuthenticationError } from './imap-errors';

const causeOf = (error: unknown): unknown => (error instanceof Error ? error.cause : undefined);

export const failsWholeRead = (error: unknown): boolean =>
  error instanceof UidValidityChangedError ||
  error instanceof ForbiddenError ||
  error instanceof GoogleTokenRejectedError ||
  isAuthenticationError(error) ||
  isAuthenticationError(causeOf(error));
