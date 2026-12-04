import punycode from 'punycode/punycode.js';
import { createUrlDomainToAscii, type HostnameUrlConstructor } from './url-domain-to-ascii';
import { mapUts46Domain } from './uts46-mapping';

const labelsToAscii = (domain: string): string =>
  mapUts46Domain(domain)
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
