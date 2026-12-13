import { withoutCssComments } from './css-comments';
import { parseCssColor, type Rgba } from './css-color';
import { type CssRule, cssRules } from './css-rules';
import { COLOR_ATTRIBUTES } from './dark-attributes';
import { type Backdrop, isPanelSurface } from './dark-colors';
import { darkDeclarations } from './dark-declarations';
import { darkElement } from './dark-element';
import { isSafeDarkRule } from './dark-rule-policy';
import { intactHtml } from './intact-html';
import type { MailPalette } from './mail-palette';
import { rewrittenSheet } from './sheet-text';

const darkRuleBody = (rule: CssRule, surface: Rgba): string | null => {
  if (rule.dark && isSafeDarkRule(rule.body)) {
    return rule.body;
  }
  const context = {
    surface,
    inherited: surface,
    attribute: undefined,
    textElsewhere: false,
    imagesAllowed: false,
  };
  return darkDeclarations(rule.body, context)?.text ?? null;
};

const darkSheet = (style: Element, surface: Rgba): boolean => {
  const source = style.textContent;
  const rules = cssRules(withoutCssComments(source));
  const bodies = rules?.map((rule) => darkRuleBody(rule, surface));
  const dark = bodies?.filter((body) => body !== null) ?? [];
  if (rules === null || dark.length < rules.length) {
    return false;
  }
  if (dark.every((body, index) => body === rules[index]?.body)) {
    return true;
  }
  const sheet = rewrittenSheet(source, rules, dark);
  if (sheet !== null) {
    style.textContent = sheet;
  }
  return sheet !== null;
};

const inheritedOf = (
  element: Element,
  surfaces: Map<Element, Backdrop>,
  surface: Rgba,
): Backdrop => {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const found = surfaces.get(parent);
    if (found !== undefined) {
      return found;
    }
  }
  return surface;
};

const darkElements = (document: Document, surface: Rgba): boolean => {
  const surfaces = new Map<Element, Backdrop>();
  return [...document.querySelectorAll(`[style], ${COLOR_ATTRIBUTES}`)].every((element) => {
    const dark = darkElement(element, surface, inheritedOf(element, surfaces, surface));
    if (dark?.surface !== undefined) {
      surfaces.set(element, dark.surface);
    }
    return dark !== null;
  });
};

export const darkenColors = (document: Document, palette: MailPalette): boolean => {
  const surface = parseCssColor(palette.background);
  if (surface === null || !isPanelSurface(surface) || document.querySelector('svg') !== null) {
    return false;
  }
  return (
    [...document.querySelectorAll('style')].every((style) => darkSheet(style, surface)) &&
    darkElements(document, surface)
  );
};

export const withDarkColors = (html: string, palette: MailPalette): string | null => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return darkenColors(document, palette) ? intactHtml(html, document) : null;
};
