export interface SocketTarget {
  readonly host: string;
  readonly port: number;
}

export interface NodeSocketError {
  readonly code: string;
  readonly message: string;
}

const SELF_SIGNED = 'DEPTH_ZERO_SELF_SIGNED_CERT';
const UNVERIFIED = 'UNABLE_TO_VERIFY_LEAF_SIGNATURE';
const EXPIRED = 'CERT_HAS_EXPIRED';

const NODE_CODES: ReadonlySet<string> = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  'EPIPE',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPROTO',
  SELF_SIGNED,
  'SELF_SIGNED_CERT_IN_CHAIN',
  UNVERIFIED,
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  EXPIRED,
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/self[- ]signed|kCFStreamErrorDomainSSL error -981[23]\b/i, SELF_SIGNED],
  [
    /certificate (?:has )?expired|expired certificate|kCFStreamErrorDomainSSL error -9814\b/i,
    EXPIRED,
  ],
  [/certificate|not trusted|kCFStreamErrorDomainSSL error -98(?:07|08|25|43)\b/i, UNVERIFIED],
  [/connection refused/i, 'ECONNREFUSED'],
  [/nodename nor servname|unknown host|no address associated|host not found/i, 'ENOTFOUND'],
  [/timed out/i, 'ETIMEDOUT'],
  [/connection reset|socket closed|closed by remote/i, 'ECONNRESET'],
  [/broken pipe/i, 'EPIPE'],
  [/no route to host/i, 'EHOSTUNREACH'],
  [/network is unreachable/i, 'ENETUNREACH'],
];

const MESSAGES: Readonly<Record<string, (target: SocketTarget) => string>> = {
  ECONNREFUSED: ({ host, port }) => `connect ECONNREFUSED ${host}:${port}`,
  ENOTFOUND: ({ host }) => `getaddrinfo ENOTFOUND ${host}`,
  ETIMEDOUT: ({ host, port }) => `connect ETIMEDOUT ${host}:${port}`,
  ECONNRESET: () => 'read ECONNRESET',
  EPIPE: () => 'write EPIPE',
  EHOSTUNREACH: ({ host, port }) => `connect EHOSTUNREACH ${host}:${port}`,
  ENETUNREACH: ({ host, port }) => `connect ENETUNREACH ${host}:${port}`,
  [SELF_SIGNED]: () => 'self-signed certificate',
  [UNVERIFIED]: () => 'unable to verify the first certificate',
  [EXPIRED]: () => 'certificate has expired',
};

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

const textOf = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  const message = field(value, 'message');
  return typeof message === 'string' ? message : 'Unknown socket error';
};

const codeOf = (value: unknown, text: string): string | undefined => {
  const code = field(value, 'code');
  if (typeof code === 'string' && NODE_CODES.has(code)) {
    return code;
  }
  return PATTERNS.find(([pattern]) => pattern.test(text))?.[1];
};

export const toNodeSocketError = (value: unknown, target: SocketTarget): NodeSocketError => {
  const text = textOf(value);
  const code = codeOf(value, text);
  if (code === undefined) {
    return { code: 'ESOCKET', message: text };
  }
  const message = MESSAGES[code]?.(target) ?? text;
  return { code, message };
};

export const nativeWriteError = (error: Error): NodeSocketError => {
  const code = field(error, 'code');
  return {
    code: typeof code === 'string' && code.length > 0 ? code : 'EPIPE',
    message: error.message,
  };
};

export const nodeSocketError = (code: string, message: string): Error =>
  Object.assign(new Error(message), { code });
