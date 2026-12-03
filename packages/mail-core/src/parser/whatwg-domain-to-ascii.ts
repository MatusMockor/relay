import { URL as WhatwgUrl } from 'whatwg-url';
import { createUrlDomainToAscii } from './url-domain-to-ascii';

export const whatwgDomainToAscii = createUrlDomainToAscii(WhatwgUrl);
