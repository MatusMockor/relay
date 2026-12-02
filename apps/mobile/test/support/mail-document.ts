import { MAIL_PAPER, mailLook } from '@relay/client/mail-html';
import { buildMailPage } from '../../src/thread/mail-page';
import { safeMailHtml } from '../../src/thread/safe-mail-html';

const BLANK = { target: '_blank', rel: 'noopener noreferrer' };
const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';
const LINK_ATTRIBUTES = ['href', 'xlink:href'];

export const finalDocument = (html: string, allowRemote = false): Document => {
  const safe = safeMailHtml(html);
  const page = buildMailPage(safe, { allowRemote, look: mailLook(safe, MAIL_PAPER) });
  return new DOMParser().parseFromString(page, 'text/html');
};

const rootsOf = (root: ParentNode): ParentNode[] => [
  root,
  ...[...root.querySelectorAll('template')].flatMap(({ content }) => rootsOf(content)),
];

export const elementsOf = (document: Document): Element[] =>
  rootsOf(document.body).flatMap((root) => [...root.querySelectorAll('*')]);

const isLink = ({ localName, namespaceURI }: Element): boolean =>
  localName === 'area' || (localName === 'a' && namespaceURI !== MATHML);

const isLocalReference = (element: Element): boolean =>
  element.namespaceURI === SVG &&
  (['image', 'feImage'].includes(element.localName) ||
    (element.getAttribute('href') ?? element.getAttribute('xlink:href') ?? '').startsWith('#'));

const isSafeLink = (element: Element): boolean =>
  /^(?:https?:\/\/|mailto:)/.test(element.getAttribute('href') ?? '') &&
  !element.hasAttribute('xlink:href') &&
  element.getAttribute('target') === BLANK.target &&
  element.getAttribute('rel') === BLANK.rel;

export const unsafeLinks = (document: Document): string[] =>
  elementsOf(document)
    .filter((element) => LINK_ATTRIBUTES.some((name) => element.hasAttribute(name)))
    .filter((element) => (isLink(element) ? !isSafeLink(element) : !isLocalReference(element)))
    .map(({ outerHTML }) => outerHTML);

const ACTIVE = [
  'noscript',
  'script',
  'template',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'base',
  'link',
  'meta',
  'animate',
  'set',
];
const ATTRIBUTES = ['ping', 'download', 'formaction', 'srcdoc'];

export const activeContent = (document: Document): string[] =>
  elementsOf(document)
    .filter(
      (element) =>
        ACTIVE.includes(element.localName.toLowerCase()) ||
        ATTRIBUTES.some((name) => element.hasAttribute(name)),
    )
    .map(({ outerHTML }) => outerHTML);
