const NOT_CONNECTED: ReadonlySet<string> = new Set([
  'EAI_AGAIN',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETDOWN',
  'ENETUNREACH',
  'ENOTFOUND',
  'UND_ERR_CONNECT_TIMEOUT',
]);

const codeOf = (error: unknown): string | null => {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  const code: unknown = Reflect.get(error, 'code');
  return typeof code === 'string' ? code : null;
};

export const neverSent = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  const code = codeOf(error.cause);
  return code !== null && NOT_CONNECTED.has(code);
};
