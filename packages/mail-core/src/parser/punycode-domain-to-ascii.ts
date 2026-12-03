import punycode from 'punycode/punycode.js';
import { createUrlDomainToAscii, type HostnameUrlConstructor } from './url-domain-to-ascii';

const IDEOGRAPHIC_FULL_STOPS = /[。．｡]/g;

const labelsToAscii = (domain: string): string =>
  domain
    .toLowerCase()
    .normalize('NFKC')
    .replace(IDEOGRAPHIC_FULL_STOPS, '.')
    .split('.')
    .map((label) => punycode.toASCII(label))
    .join('.');

export const createPunycodeDomainToAscii = (
  UrlCtor: HostnameUrlConstructor,
): ((domain: string) => string) => {
  const hostToAscii = createUrlDomainToAscii(UrlCtor);
  return (domain) => {
    try {
      return hostToAscii(labelsToAscii(domain));
    } catch {
      return '';
    }
  };
};
