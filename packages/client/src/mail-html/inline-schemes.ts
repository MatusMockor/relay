import { deletionOf } from './css-edits';
import { spliceStyle } from './css-splice';
import { parseDeclarations } from './css-text';
import { SCHEME_NAMES } from './dark-support';
import { intactHtml } from './intact-html';

const SCHEME = /color-scheme/i;

const hasScheme = (element: Element): boolean => SCHEME.test(element.getAttribute('style') ?? '');

const stripScheme = (element: Element): boolean => {
  const declarations = parseDeclarations(element.getAttribute('style') ?? '');
  const schemes = declarations?.filter(({ property }) => SCHEME_NAMES.has(property));
  return schemes !== undefined && spliceStyle(element, schemes.map(deletionOf));
};

export const withoutInlineSchemes = (html: string): string | null => {
  if (!SCHEME.test(html)) {
    return html;
  }
  const document = new DOMParser().parseFromString(html, 'text/html');
  const styled = [...document.querySelectorAll('[style]')].filter(hasScheme);
  if (styled.length === 0) {
    return html;
  }
  return styled.every(stripScheme) ? intactHtml(document) : null;
};
