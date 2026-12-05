import { appendAttributes } from './append-attributes';
import { MAX_ATTRIBUTES } from './clean-mail-body';
import { FOREIGN_CAMEL_CASE_ATTRIBUTES } from './foreign-attributes';
import { unwrapElement } from './unwrap-element';

const XHTML = 'http://www.w3.org/1999/xhtml';
const WRAPPERS = 'html, head, body';

const keepsCase = (element: Element, name: string): boolean =>
  element.namespaceURI !== XHTML && FOREIGN_CAMEL_CASE_ATTRIBUTES.has(name);

const lowerCaseAttributes = (element: Element): void => {
  if (element.attributes.length > MAX_ATTRIBUTES) {
    return;
  }
  [...element.attributes]
    .map(({ name, value }) => ({ name, value }))
    .filter(({ name }) => name !== name.toLowerCase() && !keepsCase(element, name))
    .forEach(({ name, value }) => {
      element.removeAttribute(name);
      const lower = name.toLowerCase();
      if (element.hasAttribute(lower)) {
        return;
      }
      element.setAttribute(lower, value);
    });
};

const mergeAttributes = (from: Element, into: Element): void => {
  appendAttributes(
    into,
    [...from.attributes]
      .filter(({ name }) => !into.hasAttribute(name))
      .map(({ name, value }) => ({ name, value })),
  );
};

const targetOf = (document: Document, element: Element): Element | null => {
  if (element.localName === 'html') {
    return document.documentElement;
  }
  return element.localName === 'body' ? document.body : null;
};

const flattenWrapper = (document: Document, element: Element): void => {
  const target = targetOf(document, element);
  if (target !== null) {
    mergeAttributes(element, target);
  }
  unwrapElement(element);
};

const flattenUnparsedMath = (document: Document): void => {
  [...document.body.querySelectorAll('math')]
    .filter((element) => element.namespaceURI === XHTML)
    .forEach((element) => {
      if (!element.isConnected) {
        return;
      }
      element.replaceWith(document.createTextNode(element.textContent));
    });
};

export const withHtml5Shape = (document: Document): Document => {
  flattenUnparsedMath(document);
  document.querySelectorAll('*').forEach(lowerCaseAttributes);
  document.body.querySelectorAll(WRAPPERS).forEach((element) => {
    flattenWrapper(document, element);
  });
  return document;
};
