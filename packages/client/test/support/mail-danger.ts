import { JSDOM } from 'jsdom';

const { DOMParser: BrowserParser } = new JSDOM('').window;

const MATHML = 'http://www.w3.org/1998/Math/MathML';
const ACTIVE =
  'script, iframe, frame, object, embed, form, button, link, base[href], meta[http-equiv]:not([http-equiv="Content-Security-Policy"])';
const NATIVE_ACTIVE = `${ACTIVE}, body meta[name="viewport" i]`;
const UNSAFE_ADDRESS = /^\s*(?:javascript|data|vbscript):/i;
const SHOW_COMMENT = 0x80;

export interface MailDanger {
  readonly handlers: readonly string[];
  readonly active: readonly string[];
  readonly links: readonly string[];
  readonly mathLinks: number;
  readonly comments: number;
}

export const NO_DANGER: MailDanger = {
  handlers: [],
  active: [],
  links: [],
  mathLinks: 0,
  comments: 0,
};

const commentsIn = (document: Document): number => {
  const walker = document.createTreeWalker(document, SHOW_COMMENT);
  let count = 0;
  while (walker.nextNode() !== null) {
    count += 1;
  }
  return count;
};

const addressesOf = (element: Element): string[] =>
  ['href', 'xlink:href', 'action', 'formaction']
    .map((name) => element.getAttribute(name) ?? '')
    .filter((address) => UNSAFE_ADDRESS.test(address));

const dangerMatching = (html: string, active: string): MailDanger => {
  const document = new BrowserParser().parseFromString(html, 'text/html');
  const elements = [...document.querySelectorAll('*')];
  return {
    handlers: elements.flatMap((element) =>
      [...element.attributes].map(({ name }) => name).filter((name) => /^on/i.test(name)),
    ),
    active: [...document.querySelectorAll(active)].map(({ outerHTML }) => outerHTML),
    links: elements.flatMap(addressesOf),
    mathLinks: elements.filter(
      (element) => element.namespaceURI === MATHML && element.hasAttribute('href'),
    ).length,
    comments: commentsIn(document),
  };
};

export const dangerIn = (html: string): MailDanger => dangerMatching(html, ACTIVE);

export const nativeDangerIn = (html: string): MailDanger => dangerMatching(html, NATIVE_ACTIVE);
