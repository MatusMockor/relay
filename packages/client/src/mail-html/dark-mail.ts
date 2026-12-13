import { isDarkSurface } from './color-tone';
import { withoutCssComments } from './css-comments';
import { parseCssColor, type Rgba } from './css-color';
import { cssRules, withRuleBodies } from './css-rules';
import { COLOR_ATTRIBUTES, darkAttributes } from './dark-attributes';
import type { Backdrop } from './dark-colors';
import { darkDeclarations } from './dark-declarations';
import type { MailPalette } from './mail-palette';

const darkSheet = (style: Element, surface: Rgba): boolean => {
  const css = withoutCssComments(style.textContent);
  const rules = cssRules(css);
  const bodies = rules?.map((rule) =>
    rule.dark ? rule.body : darkDeclarations(rule.body, surface, surface),
  );
  const dark = bodies?.filter((body) => body !== null) ?? [];
  if (rules === null || dark.length < rules.length) {
    return false;
  }
  if (dark.some((body, index) => body !== rules[index]?.body)) {
    style.textContent = withRuleBodies(css, rules, dark);
  }
  return true;
};

const darkStyle = (element: Element, surface: Rgba, backdrop: Backdrop): boolean => {
  const style = element.getAttribute('style');
  const dark = style === null ? null : darkDeclarations(style, surface, backdrop);
  if (style !== null && dark !== null && dark !== style) {
    element.setAttribute('style', dark);
  }
  return style === null || dark !== null;
};

const darkElement = (element: Element, surface: Rgba): boolean => {
  const backdrop = darkAttributes(element, surface);
  return backdrop !== null && darkStyle(element, surface, backdrop);
};

export const darkenColors = (document: Document, palette: MailPalette): boolean => {
  const surface = parseCssColor(palette.background);
  if (surface === null || !isDarkSurface(surface) || document.querySelector('svg') !== null) {
    return false;
  }
  return (
    [...document.querySelectorAll('style')].every((style) => darkSheet(style, surface)) &&
    [...document.querySelectorAll(`[style], ${COLOR_ATTRIBUTES}`)].every((element) =>
      darkElement(element, surface),
    )
  );
};

export const withDarkColors = (html: string, palette: MailPalette): string | null => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return darkenColors(document, palette) ? document.documentElement.outerHTML : null;
};
