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
  if (value === null) {
    return undefined;
  }
  const legacy = legacyColorValue(value);
  const color = legacy === null ? null : parseCssColor(legacy);
  return color !== null && color.a >= 1 ? color : null;
};

const setMapped = (element: Element, name: string, color: Rgba, mapped: Rgba): void => {
  if (mapped !== color) {
    element.setAttribute(name, colorText(mapped));
  }
};

const textNamesOf = (element: Element): readonly string[] =>
  TEXT_ATTRIBUTES[element.localName] ?? [];

export const declaresTextAttribute = (element: Element): boolean =>
  textNamesOf(element).some((name) => element.hasAttribute(name));

export const darkBackgroundAttribute = (
  element: Element,
  surface: Rgba,
  paired: boolean,
): Backdrop | null | undefined => {
  const color = colorAttribute(element, 'bgcolor');
  if (color === undefined || color === null) {
    return color;
  }
  const mapped = darkSurface(color, surface, paired);
  if (mapped === null) {
    return null;
  }
  setMapped(element, 'bgcolor', color, mapped);
  return mapped === color ? 'own' : mapped;
};

export const darkBorderAttribute = (element: Element, surface: Rgba): void => {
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

export const darkTextAttributes = (element: Element, backdrop: Backdrop): boolean =>
  textNamesOf(element).every((name) => darkTextAttribute(element, name, backdrop));
