import punycode from 'punycode/punycode.js';
import legacyUrl from 'url/url.js';
import { currentGlobal, lazyGlobalConstructor } from './lazy-global';

const FILE_PREFIX = 'file://';

export const { parse, resolve, resolveObject, format, Url } = legacyUrl;

export const domainToASCII = (domain: string): string => {
  try {
    return punycode.toASCII(domain.toLowerCase());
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
  if (!href.startsWith(FILE_PREFIX)) {
    throw new TypeError('The URL must be of scheme file');
  }
  return decodeURIComponent(href.slice(FILE_PREFIX.length).replace(/[?#].*$/, ''));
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
