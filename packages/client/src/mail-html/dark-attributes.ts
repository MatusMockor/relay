import { colorText, legacyColorValue } from './color-text';
import { parseCssColor, type Rgba } from './css-color';
import { type Backdrop, darkLine, darkSurface, darkText } from './dark-colors';

const TEXT_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  font: ['color'],
  body: ['text', 'link', 'vlink', 'alink'],
};

export const COLOR_ATTRIBUTES =
  '[bgcolor], [bordercolor], font[color], body[text], body[link], body[vlink], body[alink]';

const colorAttribute = (element: Element, name: string): Rgba | null | undefined => {
  const value = element.getAttribute(name);
  return value === null ? undefined : parseCssColor(legacyColorValue(value));
};

const setMapped = (element: Element, name: string, color: Rgba, mapped: Rgba): void => {
  if (mapped !== color) {
    element.setAttribute(name, colorText(mapped));
  }
};

const backdropOf = (color: Rgba, mapped: Rgba, surface: Rgba): Backdrop => {
  if (mapped.a < 1) {
    return surface;
  }
  return mapped === color ? 'own' : mapped;
};

const darkBackgroundAttribute = (element: Element, surface: Rgba): Backdrop | null => {
  const color = colorAttribute(element, 'bgcolor');
  if (color === undefined) {
    return surface;
  }
  if (color === null) {
    return null;
  }
  const mapped = darkSurface(color, surface);
  setMapped(element, 'bgcolor', color, mapped);
  return backdropOf(color, mapped, surface);
};

const darkBorderAttribute = (element: Element, surface: Rgba): void => {
  const color = colorAttribute(element, 'bordercolor');
  if (color !== undefined && color !== null) {
    setMapped(element, 'bordercolor', color, darkLine(color, surface));
  }
};

const darkTextAttribute = (element: Element, name: string, backdrop: Backdrop): boolean => {
  const color = colorAttribute(element, name);
  if (color === undefined) {
    return true;
  }
  if (color === null) {
    return false;
  }
  setMapped(element, name, color, darkText(color, backdrop));
  return true;
};

export const darkAttributes = (element: Element, surface: Rgba): Backdrop | null => {
  const backdrop = darkBackgroundAttribute(element, surface);
  if (backdrop === null) {
    return null;
  }
  darkBorderAttribute(element, surface);
  const names = TEXT_ATTRIBUTES[element.localName] ?? [];
  return names.every((name) => darkTextAttribute(element, name, backdrop)) ? backdrop : null;
};
