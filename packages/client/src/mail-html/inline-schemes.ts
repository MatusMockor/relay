import { parseDeclarations, serializeDeclarations } from './css-text';
import { SCHEME_NAMES } from './dark-support';
import { intactHtml } from './intact-html';

const SCHEME = /color-scheme/i;

const hasScheme = (element: Element): boolean => SCHEME.test(element.getAttribute('style') ?? '');

const stripScheme = (element: Element): void => {
  const declarations = parseDeclarations(element.getAttribute('style') ?? '');
  if (declarations === null) {
    element.removeAttribute('style');
    return;
  }
  const kept = declarations.filter(({ property }) => !SCHEME_NAMES.has(property.toLowerCase()));
  element.setAttribute('style', serializeDeclarations(kept));
};

export const withoutInlineSchemes = (html: string): string => {
  if (!SCHEME.test(html)) {
    return html;
  }
  const document = new DOMParser().parseFromString(html, 'text/html');
  const styled = [...document.querySelectorAll('[style]')].filter(hasScheme);
  if (styled.length === 0) {
    return html;
  }
  styled.forEach(stripScheme);
  return intactHtml(html, document) ?? html;
};
