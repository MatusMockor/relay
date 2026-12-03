import { tr46DomainToAscii } from './tr46-domain-to-ascii';
import { urlDomainToAscii } from './url-domain-to-ascii';

const urlSupportsIdna = (): boolean => {
  try {
    return urlDomainToAscii('bücher.example') === 'xn--bcher-kva.example';
  } catch {
    return false;
  }
};

export const domainToAscii: (domain: string) => string = urlSupportsIdna()
  ? urlDomainToAscii
  : tr46DomainToAscii;
