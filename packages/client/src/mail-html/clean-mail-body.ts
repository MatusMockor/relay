import { SHOW_COMMENT, TEXT_NODE } from './dom-constants';
import { withoutEditableText } from './editable-css';
import { isExternalUrl } from './external-url';
import { REMOVED_ATTRIBUTES, REMOVED_ELEMENTS, UNWRAPPED_ELEMENTS } from './mail-rules';
import { unwrapElement } from './unwrap-element';

const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';

export const MAX_ATTRIBUTES = 1_000;

export interface MailCleanRules {
  readonly dropsViewport: boolean;
}

export const SHARED_CLEAN_RULES: MailCleanRules = { dropsViewport: false };
export const NATIVE_CLEAN_RULES: MailCleanRules = { dropsViewport: true };

const RAW_TEXT: ReadonlySet<string> = new Set(['style', 'xmp', 'plaintext']);
const SVG_IMAGES: ReadonlySet<string> = new Set(['image', 'feimage']);

const ADDRESSES = ['href', 'xlink:href'];
const EVENT_HANDLER = /^on/i;
const ANGLE_RUN = /<+(script)?/gi;

const nameOf = ({ localName }: Element): string => localName.toLowerCase();

const withoutScriptStart = (text: string): string =>
  text.replace(ANGLE_RUN, (run: string, script?: string) => script ?? run);

const removeAttributes = (element: Element, names: readonly string[]): void => {
  names.forEach((name) => {
    element.removeAttribute(name);
  });
};

const addressOf = (element: Element): string =>
  element.getAttribute('href') ?? element.getAttribute('xlink:href') ?? '';

const isLink = (element: Element): boolean => nameOf(element) === 'a' || nameOf(element) === 'area';

const keepsAddress = (element: Element): boolean =>
  element.namespaceURI === SVG &&
  (SVG_IMAGES.has(nameOf(element)) ||
    ADDRESSES.every((name) => (element.getAttribute(name) ?? '#').startsWith('#')));

const cleanAddress = (element: Element): void => {
  if (element.namespaceURI === MATHML || !isLink(element)) {
    removeAttributes(element, keepsAddress(element) ? [] : ADDRESSES);
    return;
  }
  const address = addressOf(element);
  removeAttributes(element, [...ADDRESSES, 'target', 'rel']);
  if (!isExternalUrl(address)) {
    return;
  }
  element.setAttribute('href', new URL(address).href);
  element.setAttribute('target', '_blank');
  element.setAttribute('rel', 'noopener noreferrer');
};

const eventHandlersOf = (element: Element): string[] =>
  [...element.attributes].map(({ name }) => name).filter((name) => EVENT_HANDLER.test(name));

const cleanAttributes = (element: Element): void => {
  removeAttributes(element, eventHandlersOf(element));
  removeAttributes(element, REMOVED_ATTRIBUTES);
  cleanAddress(element);
  [...element.attributes].forEach((attribute) => {
    const text = withoutScriptStart(attribute.value);
    const value = attribute.name === 'style' ? withoutEditableText(text) : text;
    if (value === attribute.value) {
      return;
    }
    attribute.value = value;
  });
};

const checkAttributes = (element: Element): void => {
  if (element.attributes.length > MAX_ATTRIBUTES) {
    throw new Error('Mail element has too many attributes');
  }
};

const isViewport = (element: Element): boolean =>
  (element.getAttribute('name') ?? '').trim().toLowerCase() === 'viewport';

const isRemovedMeta = (element: Element, rules: MailCleanRules): boolean =>
  nameOf(element) === 'meta' &&
  (element.hasAttribute('http-equiv') || (rules.dropsViewport && isViewport(element)));

const cleanElement = (element: Element, rules: MailCleanRules): void => {
  checkAttributes(element);
  if (REMOVED_ELEMENTS.has(nameOf(element)) || isRemovedMeta(element, rules)) {
    element.remove();
    return;
  }
  if (UNWRAPPED_ELEMENTS.has(nameOf(element))) {
    unwrapElement(element);
    return;
  }
  cleanAttributes(element);
};

const removeComments = (document: Document): void => {
  const comments: Node[] = [];
  const walker = document.createTreeWalker(document, SHOW_COMMENT);
  while (walker.nextNode() !== null) {
    comments.push(walker.currentNode);
  }
  comments.forEach((comment) => {
    comment.parentNode?.removeChild(comment);
  });
};

const cleanText = (element: Element): void => {
  if (!element.isConnected) {
    return;
  }
  const first = element.firstChild;
  if (RAW_TEXT.has(nameOf(element))) {
    const text = withoutScriptStart(element.textContent);
    element.textContent = nameOf(element) === 'style' ? withoutEditableText(text) : text;
    return;
  }
  if (first?.nodeType !== TEXT_NODE || !element.matches('pre, listing')) {
    return;
  }
  first.textContent = (first.textContent ?? '').replace(/^\n+/, '');
};

export const cleanMailBody = (document: Document, rules = SHARED_CLEAN_RULES): void => {
  checkAttributes(document.body);
  removeComments(document);
  [document.documentElement, ...document.body.querySelectorAll('*')].forEach((element) => {
    cleanElement(element, rules);
  });
  cleanAttributes(document.body);
  document.body.querySelectorAll('*').forEach(cleanText);
};
