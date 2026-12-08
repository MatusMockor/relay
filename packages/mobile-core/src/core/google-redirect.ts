import { OAuthFlowError } from '@relay/local-runtime';
import { GOOGLE_REDIRECT_PATH } from '@relay/shared/domain';

const ACCESS_DENIED = 'access_denied';

export class OAuthDeniedError extends OAuthFlowError {
  constructor() {
    super('Prístup k pošte v Google účte nebol povolený.');
  }
}

export class OAuthRedirectInvalidError extends OAuthFlowError {
  constructor() {
    super('Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.');
  }
}

const parseUrl = (value: string): URL => {
  try {
    return new URL(value);
  } catch {
    throw new OAuthRedirectInvalidError();
  }
};

const hasAuthority = (url: URL): boolean =>
  url.host !== '' || url.username !== '' || url.password !== '' || url.port !== '';

const schemePrefixOf = (redirectUri: string): string =>
  redirectUri.slice(0, redirectUri.indexOf(':') + 1);

const hasExactPath = (callbackUrl: string, redirectUri: string): boolean => {
  const prefix = schemePrefixOf(redirectUri);
  if (prefix === '' || !callbackUrl.startsWith(prefix)) {
    return false;
  }
  const rest = callbackUrl.slice(prefix.length);
  return rest === GOOGLE_REDIRECT_PATH || rest.startsWith(`${GOOGLE_REDIRECT_PATH}?`);
};

const isControl = (code: number): boolean => code < 0x20 || code === 0x7f;

const hasControl = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    if (isControl(value.charCodeAt(index))) {
      return true;
    }
  }
  return false;
};

const decodes = (part: string): boolean => {
  try {
    decodeURIComponent(part.replaceAll('+', ' '));
    return true;
  } catch {
    return false;
  }
};

const hasCleanEncoding = (callbackUrl: string): boolean => {
  if (hasControl(callbackUrl)) {
    return false;
  }
  const queryStart = callbackUrl.indexOf('?');
  const query = queryStart === -1 ? '' : callbackUrl.slice(queryStart + 1);
  return query.split(/[&=]/).every(decodes);
};

const hasUniqueKeys = (params: URLSearchParams): boolean => {
  const keys = [...params.keys()];
  return new Set(keys).size === keys.length;
};

const expectRedirectShape = (callbackUrl: string, redirectUri: string): URLSearchParams => {
  if (!hasCleanEncoding(callbackUrl) || !hasExactPath(callbackUrl, redirectUri)) {
    throw new OAuthRedirectInvalidError();
  }
  const callback = parseUrl(callbackUrl);
  const expected = parseUrl(redirectUri);
  if (callback.protocol !== expected.protocol || hasAuthority(callback)) {
    throw new OAuthRedirectInvalidError();
  }
  if (callback.pathname !== GOOGLE_REDIRECT_PATH || callbackUrl.includes('#')) {
    throw new OAuthRedirectInvalidError();
  }
  if (!hasUniqueKeys(callback.searchParams)) {
    throw new OAuthRedirectInvalidError();
  }
  return callback.searchParams;
};

const singleValue = (params: URLSearchParams, key: string): string | null => {
  const values = params.getAll(key);
  if (values.length > 1) {
    throw new OAuthRedirectInvalidError();
  }
  return values[0] ?? null;
};

export const readGoogleRedirect = (
  callbackUrl: string,
  redirectUri: string,
  expectedState: string,
): string => {
  const params = expectRedirectShape(callbackUrl, redirectUri);
  if (singleValue(params, 'state') !== expectedState) {
    throw new OAuthRedirectInvalidError();
  }
  const code = singleValue(params, 'code');
  const error = singleValue(params, 'error');
  if (error === ACCESS_DENIED && code === null) {
    throw new OAuthDeniedError();
  }
  if (error !== null || code === null || code === '') {
    throw new OAuthRedirectInvalidError();
  }
  return code;
};
