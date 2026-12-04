import punycode from 'punycode/punycode.js';
import { createUrlDomainToAscii, type HostnameUrlConstructor } from './url-domain-to-ascii';
import { mapUts46Domain } from './uts46-mapping';
import { startsWithArabicNumber } from './bidi-arabic-number';

const A_LABEL_PREFIX = 'xn--';
const isAscii = (label: string): boolean =>
  Array.from(label).every((character) => (character.codePointAt(0) ?? 0) <= 0x7f);

const checkedALabel = (label: string): string => {
  if (!isAscii(label)) {
    throw new RangeError(`Invalid A-label "${label}"`);
  }
  const decoded = punycode.decode(label.slice(A_LABEL_PREFIX.length));
  if (decoded === '' || mapUts46Domain(decoded) !== decoded) {
    throw new RangeError(`Invalid A-label "${label}"`);
  }
  return label;
};

const labelToAscii = (label: string): string => {
  if (label.startsWith(A_LABEL_PREFIX)) {
    return checkedALabel(label);
  }
  if (startsWithArabicNumber(label)) {
    throw new RangeError(`Bidi rule violation in "${label}"`);
  }
  return punycode.toASCII(label);
};

const labelsToAscii = (domain: string): string =>
  mapUts46Domain(domain).split('.').map(labelToAscii).join('.');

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
