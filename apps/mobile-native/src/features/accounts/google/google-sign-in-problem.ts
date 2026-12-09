import { MailClientError } from '@relay/client';
import { classifyConnectionError } from '@relay/client/accounts';
import {
  GOOGLE_ACCOUNT_MISMATCH,
  GOOGLE_IDENTITY_UNVERIFIED,
  GOOGLE_SIGN_IN_CANCELLED,
  GOOGLE_SIGN_IN_DENIED,
  GOOGLE_SIGN_IN_INVALID,
  GOOGLE_SIGN_IN_NOT_CONFIGURED,
} from '@relay/shared';

const DUPLICATE_ACCOUNT = 'Tento účet už máš pridaný.';
const TOKEN_FAILED =
  'Prihlásenie cez Google sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.';
const SIGN_IN_FAILED = 'Prihlásenie cez Google sa nepodarilo dokončiť. Skús to znova.';
const SIGN_IN_TIMED_OUT = 'Prihlásenie cez Google trvalo príliš dlho. Skús to znova.';
const GMAIL_REFUSED = 'Gmail neprijal prihlásenie cez Google. Skús sa prihlásiť znova.';
const GMAIL_UNREACHABLE = 'Pripojenie ku Gmailu zlyhalo.';

const SHOWN = new Set([
  GOOGLE_SIGN_IN_NOT_CONFIGURED,
  GOOGLE_SIGN_IN_DENIED,
  GOOGLE_SIGN_IN_INVALID,
  GOOGLE_IDENTITY_UNVERIFIED,
]);

const TOKEN_FAILURES = [/^Google token request failed/, /^Platform call oauth\.token timed out$/];

const PLATFORM_DEADLINE = /^Platform call \S+ timed out$/;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : '');

const connectionProblem = (error: unknown): string => {
  const [problem] = classifyConnectionError(error);
  if (problem === undefined) {
    return GMAIL_UNREACHABLE;
  }
  return problem.kind === 'login' ? GMAIL_REFUSED : problem.message;
};

export const googleSignInProblem = (error: unknown): string | null => {
  const message = messageOf(error);
  if (message === GOOGLE_SIGN_IN_CANCELLED) {
    return null;
  }
  if (error instanceof MailClientError && error.code === 'conflict') {
    return DUPLICATE_ACCOUNT;
  }
  if (TOKEN_FAILURES.some((pattern) => pattern.test(message))) {
    return TOKEN_FAILED;
  }
  if (PLATFORM_DEADLINE.test(message)) {
    return SIGN_IN_TIMED_OUT;
  }
  if (message.startsWith('Could not connect to')) {
    return connectionProblem(error);
  }
  return SHOWN.has(message) ? message : SIGN_IN_FAILED;
};

export const googleReloginProblem = (error: unknown, email: string): string | null => {
  if (messageOf(error) === GOOGLE_ACCOUNT_MISMATCH) {
    return `${GOOGLE_ACCOUNT_MISMATCH} Prihlás sa účtom ${email}.`;
  }
  return googleSignInProblem(error);
};
