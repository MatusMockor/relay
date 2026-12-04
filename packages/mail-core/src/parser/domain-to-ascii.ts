import { createPunycodeDomainToAscii } from './punycode-domain-to-ascii';
import { createUrlDomainToAscii } from './url-domain-to-ascii';

export type DomainToAsciiKind = 'url' | 'punycode';

const runtimeDomainToAscii = createUrlDomainToAscii(URL);

const runtimeUrlSupportsIdna = (): boolean => {
  try {
    return runtimeDomainToAscii('bücher.example') === 'xn--bcher-kva.example';
  } catch {
    return false;
  }
};

export const domainToAsciiKind: DomainToAsciiKind = runtimeUrlSupportsIdna() ? 'url' : 'punycode';

export const domainToAscii: (domain: string) => string =
  domainToAsciiKind === 'url' ? runtimeDomainToAscii : createPunycodeDomainToAscii(URL);
