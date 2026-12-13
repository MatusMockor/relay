import { addsActiveCss } from './active-css';

const RAW_TEXT: ReadonlySet<string> = new Set(['style', 'title', 'textarea', 'xmp', 'noscript']);

const attributesOf = (element: Element): string =>
  element
    .getAttributeNames()
    .sort()
    .map((name) => [name, element.getAttribute(name) ?? ''])
    .filter(([, value]) => value !== '')
    .map(([name, value]) => `${name ?? ''}=${value ?? ''}`)
    .join('\u0000');

const elementPrint = (element: Element): string =>
  [
    element.localName,
    attributesOf(element),
    RAW_TEXT.has(element.localName) ? element.textContent : '',
  ].join('\u0001');

const fingerprint = (root: ParentNode): string =>
  [...root.querySelectorAll('*')].map(elementPrint).join('\u0002');

export const intactHtml = (source: string, document: Document): string | null => {
  const html = document.documentElement.outerHTML;
  const reparsed = new DOMParser().parseFromString(html, 'text/html');
  if (fingerprint(reparsed) !== fingerprint(document) || addsActiveCss(source, html)) {
    return null;
  }
  return html;
};
