import type { ApiErrorCode } from '@relay/shared';
import { type ConnectionProblemKind, connectionProblemKind } from '../accounts/connection-problem';
import { MailClientError, UserFacingError } from '../data/errors';

export interface SendFailure {
  readonly message: string;
  readonly detail?: string;
}

const UNCERTAIN = 'Nie je isté, či sa mail odoslal. Kým ho pošleš znova, skontroluj Odoslané.';
const NOT_SENT = 'Mail sa neodoslal.';
const REFUSED = 'Mail sa neodoslal, server ho odmietol.';

const REASONS: Readonly<Record<ConnectionProblemKind, string>> = {
  unreachable: 'Mail sa neodoslal, server na odosielanie je nedostupný.',
  login: 'Mail sa neodoslal, server na odosielanie odmietol prihlásenie.',
  certificate: 'Mail sa neodoslal, certifikát servera na odosielanie nie je dôveryhodný.',
  other: NOT_SENT,
};

const REJECTION = /(?:^|\s)[45]\d\d[ -]/;
const NEVER_CONNECTED = /ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN/;

const UNKNOWN_OUTCOMES: ReadonlySet<ApiErrorCode> = new Set(['internal', 'conflict', 'not_found']);

const isRejected = (kind: ConnectionProblemKind, message: string): boolean =>
  kind === 'login' || kind === 'certificate' || REJECTION.test(message);

const isUnprovenFailure = ({ code, message, status }: MailClientError): boolean =>
  status !== null &&
  code === 'provider_error' &&
  !NEVER_CONNECTED.test(message) &&
  !isRejected(connectionProblemKind(message), message);

const isUncertain = (error: MailClientError): boolean =>
  error.delivery === 'uncertain' || UNKNOWN_OUTCOMES.has(error.code) || isUnprovenFailure(error);

export const isUncertainSend = (error: unknown): boolean =>
  !(error instanceof UserFacingError) &&
  (!(error instanceof MailClientError) || isUncertain(error));

const reasonOf = (error: unknown): string => {
  if (!(error instanceof MailClientError) || error.code !== 'provider_error') {
    return NOT_SENT;
  }
  const kind = connectionProblemKind(error.message);
  return kind === 'other' && REJECTION.test(error.message) ? REFUSED : REASONS[kind];
};

const detailOf = (error: unknown): Pick<SendFailure, 'detail'> =>
  error instanceof Error ? { detail: error.message } : {};

export const describeSendFailure = (error: unknown, started = true): SendFailure => {
  if (error instanceof UserFacingError) {
    return { message: `${NOT_SENT} ${error.message}.` };
  }
  const message = started && isUncertainSend(error) ? UNCERTAIN : reasonOf(error);
  return { message, ...detailOf(error) };
};
