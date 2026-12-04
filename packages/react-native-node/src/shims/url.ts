import punycode from 'punycode/punycode.js';
import legacyUrl from 'url/url.js';
import { currentGlobal, lazyGlobalConstructor } from './lazy-global';
import { uts46DomainToAscii } from './uts46-domain';

const FILE_URL = /^file:\/\/([^/?#]*)(\/[^?#]*)?/i;
const ENCODED_SLASH = /%2f/i;

export const { parse, resolve, resolveObject, format, Url } = legacyUrl;

export const domainToASCII = (domain: string): string => {
  try {
    return uts46DomainToAscii(domain);
  } catch {
    return '';
  }
};

export const domainToUnicode = (domain: string): string => {
  try {
    return punycode.toUnicode(domain.toLowerCase());
  } catch {
    return '';
  }
};

export const fileURLToPath = (value: string | { href: string }): string => {
  const href = typeof value === 'string' ? value : value.href;
  const match = FILE_URL.exec(href);
  if (match === null) {
    throw new TypeError('The URL must be of scheme file');
  }
  const [, host = '', path = '/'] = match;
  if (host !== '' && host.toLowerCase() !== 'localhost') {
    throw new TypeError('File URL host must be "localhost" or empty');
  }
  if (ENCODED_SLASH.test(path)) {
    throw new TypeError('File URL path must not include encoded / characters');
  }
  return decodeURIComponent(path);
};

export const URL = lazyGlobalConstructor('URL') as typeof globalThis.URL;
export const URLSearchParams = lazyGlobalConstructor(
  'URLSearchParams',
) as typeof globalThis.URLSearchParams;

export default {
  parse,
  resolve,
  resolveObject,
  format,
  Url,
  domainToASCII,
  domainToUnicode,
  fileURLToPath,
  get URL(): unknown {
    return currentGlobal('URL');
  },
  get URLSearchParams(): unknown {
    return currentGlobal('URLSearchParams');
  },
};
