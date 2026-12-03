import punycode from 'punycode/punycode.js';
import legacyUrl from 'url/url.js';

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

export const URL = globalThis.URL;
export const URLSearchParams = globalThis.URLSearchParams;

export default {
  parse,
  resolve,
  resolveObject,
  format,
  Url,
  domainToASCII,
  domainToUnicode,
  fileURLToPath,
  URL,
  URLSearchParams,
};
