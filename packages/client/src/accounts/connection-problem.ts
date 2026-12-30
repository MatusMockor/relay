import type { ImapSmtpSettings, TestConnectionResponse } from '@relay/shared';

export type ConnectionProblemKind = 'unreachable' | 'login' | 'certificate' | 'other';

type Protocol = 'imap' | 'smtp';

export interface ConnectionProblem {
  readonly kind: ConnectionProblemKind;
  readonly protocol: Protocol;
  readonly message: string;
}

interface Failure {
  readonly protocol: Protocol;
  readonly error: string;
}

const KIND_PATTERNS: readonly (readonly [RegExp, ConnectionProblemKind])[] = [
  [
    /certificate|CERT_HAS_EXPIRED|SELF_SIGNED_CERT|ERR_TLS_CERT_ALTNAME_INVALID|altnames/i,
    'certificate',
  ],
  [
    /invalid credentials|authenticationfailed|authentication failed|(?:^|\s)535[ -]|invalid login|\bEAUTH\b/i,
    'login',
  ],
  [
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|timed? ?out/i,
    'unreachable',
  ],
];

const HOST_IN_ERROR =
  /(?:ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN) ([^\s:]+)/;
const PROVIDER_FAILURE = /^Could not connect to [^\s]+: (.+)$/s;
const PROTOCOL_SEGMENT = /(?:^|; )(IMAP|SMTP): /g;

export const connectionProblemKind = (error: string): ConnectionProblemKind =>
  KIND_PATTERNS.find(([pattern]) => pattern.test(error))?.[1] ?? 'other';

const unreachableText = (host: string | null): string =>
  host === null
    ? 'Server je nedostupný. Skontroluj adresu a port.'
    : `Server ${host} je nedostupný. Skontroluj adresu a port.`;

const textOf = (kind: ConnectionProblemKind, host: string | null): string => {
  if (kind === 'unreachable') {
    return unreachableText(host);
  }
  if (kind === 'login') {
    return 'Prihlásenie zlyhalo. Skontroluj e-mail a heslo.';
  }
  if (kind === 'certificate') {
    return 'Certifikát servera nie je dôveryhodný.';
  }
  return 'Pripojenie k serveru zlyhalo.';
};

const toProblems = (
  failures: readonly Failure[],
  settings: ImapSmtpSettings | undefined,
): readonly ConnectionProblem[] =>
  failures.map(({ protocol, error }) => {
    const kind = connectionProblemKind(error);
    const host = settings?.[protocol].host ?? HOST_IN_ERROR.exec(error)?.[1] ?? null;
    const text = textOf(kind, host);
    const message = failures.length > 1 ? `${protocol.toUpperCase()}: ${text}` : text;
    return { kind, protocol, message };
  });

export const classifyConnectionTest = (
  result: TestConnectionResponse,
  settings?: ImapSmtpSettings,
): readonly ConnectionProblem[] => {
  const protocols: readonly Protocol[] = ['imap', 'smtp'];
  const failures = protocols
    .filter((protocol) => !result[protocol].ok)
    .map((protocol) => ({ protocol, error: result[protocol].error ?? '' }));
  return toProblems(failures, settings);
};

const segmentsOf = (detail: string): readonly Failure[] => {
  const markers = [...detail.matchAll(PROTOCOL_SEGMENT)];
  return markers.map((marker, index) => ({
    protocol: marker[1] === 'SMTP' ? 'smtp' : 'imap',
    error: detail.slice(marker.index + marker[0].length, markers[index + 1]?.index),
  }));
};

export const classifyConnectionError = (
  error: unknown,
  settings?: ImapSmtpSettings,
): readonly ConnectionProblem[] => {
  const detail = PROVIDER_FAILURE.exec(error instanceof Error ? error.message : '')?.[1];
  if (detail === undefined) {
    return [];
  }
  const segments = segmentsOf(detail);
  return toProblems(
    segments.length > 0 ? segments : [{ protocol: 'imap', error: detail }],
    settings,
  );
};
