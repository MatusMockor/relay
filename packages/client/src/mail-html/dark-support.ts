import { withoutCssComments } from './css-comments';
import { cssRules, DARK_MEDIA } from './css-rules';
import { parseDeclarations } from './css-text';

const DARK = /\bdark\b/i;
export const SCHEME_NAMES: ReadonlySet<string> = new Set([
  'color-scheme',
  'supported-color-schemes',
]);

const declaresDark = (declarations: string): boolean =>
  (parseDeclarations(declarations) ?? []).some(
    ({ property, value }) => SCHEME_NAMES.has(property.toLowerCase()) && DARK.test(value),
  );

const metaDeclaresDark = (meta: Element): boolean =>
  SCHEME_NAMES.has((meta.getAttribute('name') ?? '').trim().toLowerCase()) &&
  DARK.test(meta.getAttribute('content') ?? '');

const sheetDeclaresDark = (style: Element): boolean => {
  const css = withoutCssComments(style.textContent);
  return DARK_MEDIA.test(css) || (cssRules(css) ?? []).some((rule) => declaresDark(rule.body));
};

export const supportsDarkScheme = (document: Document): boolean =>
  [...document.querySelectorAll('meta[name]')].some(metaDeclaresDark) ||
  [...document.querySelectorAll('style')].some(sheetDeclaresDark) ||
  [...document.querySelectorAll('[style]')].some((element) =>
    declaresDark(element.getAttribute('style') ?? ''),
  );
