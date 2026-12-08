import { describeError, MailClientError } from '@relay/client';
import { classifyConnectionError } from '@relay/client/accounts';
import { GOOGLE_SIGN_IN_CANCELLED } from '@relay/shared';

const DUPLICATE_ACCOUNT = 'Tento účet už máš pridaný.';
const TOKEN_FAILED =
  'Prihlásenie cez Google sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.';
const GMAIL_UNREACHABLE = 'Pripojenie ku Gmailu zlyhalo.';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : '');

export const googleSignInProblem = (error: unknown): string | null => {
  const message = messageOf(error);
  if (message === GOOGLE_SIGN_IN_CANCELLED) {
    return null;
  }
  if (error instanceof MailClientError && error.code === 'conflict') {
    return DUPLICATE_ACCOUNT;
  }
  if (message.startsWith('Google token request failed')) {
    return TOKEN_FAILED;
  }
  if (message.startsWith('Could not connect to')) {
    return classifyConnectionError(error)[0]?.message ?? GMAIL_UNREACHABLE;
  }
  return describeError(error);
};
