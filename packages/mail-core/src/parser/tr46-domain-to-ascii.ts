import { toASCII } from 'tr46';

const LAST_C0_CONTROL_OR_SPACE = 0x20;
const DELETE = 0x7f;
const FORBIDDEN_SYMBOLS = new Set('#%/:<>?@[\\]^|');

const isForbiddenDomainCodePoint = (char: string): boolean => {
  const code = char.charCodeAt(0);
  return code <= LAST_C0_CONTROL_OR_SPACE || code === DELETE || FORBIDDEN_SYMBOLS.has(char);
};

export const tr46DomainToAscii = (domain: string): string => {
  const ascii = toASCII(domain, {
    checkBidi: true,
    checkHyphens: false,
    checkJoiners: true,
    useSTD3ASCIIRules: false,
    verifyDNSLength: false,
    transitionalProcessing: false,
  });
  if (ascii === null || Array.from(ascii).some(isForbiddenDomainCodePoint)) {
    return '';
  }
  return ascii;
};
