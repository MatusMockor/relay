import { parseCssColor, type Rgba } from './css-color';
import { COLOR_ATTRIBUTES } from './dark-attributes';
import { type Backdrop, isPanelSurface } from './dark-colors';
import { darkElement } from './dark-element';
import { landsOnKeptSurface } from './dark-kept-surfaces';
import { darkSheets } from './dark-sheets';
import { intactHtml } from './intact-html';
import type { MailPalette } from './mail-palette';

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

const darkElements = (document: Document, surface: Rgba): Map<Element, Backdrop> | null => {
  const surfaces = new Map<Element, Backdrop>();
  const darkened = [...document.querySelectorAll(`[style], ${COLOR_ATTRIBUTES}`)].every(
    (element) => {
      const dark = darkElement(element, surface, inheritedOf(element, surfaces, surface));
      if (dark?.surface !== undefined) {
        surfaces.set(element, dark.surface);
      }
      return dark !== null;
    },
  );
  return darkened ? surfaces : null;
};

const hasBackgroundImage = (document: Document): boolean =>
  [...document.querySelectorAll('[background]')].some(
    (element) => (element.getAttribute('background') ?? '').trim() !== '',
  );

const isDarkenable = (document: Document, surface: Rgba | null): surface is Rgba =>
  surface !== null &&
  isPanelSurface(surface) &&
  document.querySelector('svg') === null &&
  !hasBackgroundImage(document);

export const darkenColors = (document: Document, palette: MailPalette): boolean => {
  const surface = parseCssColor(palette.background);
  if (!isDarkenable(document, surface)) {
    return false;
  }
  const recolored = darkSheets(document, surface);
  const surfaces = recolored === null ? null : darkElements(document, surface);
  return recolored !== null && surfaces !== null && !landsOnKeptSurface(surfaces, recolored);
};

export const withDarkColors = (html: string, palette: MailPalette): string | null => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return darkenColors(document, palette) ? intactHtml(document) : null;
};
