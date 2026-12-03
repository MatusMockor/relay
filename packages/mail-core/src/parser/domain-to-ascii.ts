import { createUrlDomainToAscii } from './url-domain-to-ascii';
import { whatwgDomainToAscii } from './whatwg-domain-to-ascii';

const runtimeDomainToAscii = createUrlDomainToAscii(URL);

const runtimeUrlSupportsIdna = (): boolean => {
  try {
    return runtimeDomainToAscii('bücher.example') === 'xn--bcher-kva.example';
  } catch {
    return false;
  }
};

export const domainToAscii: (domain: string) => string = runtimeUrlSupportsIdna()
  ? runtimeDomainToAscii
  : whatwgDomainToAscii;
