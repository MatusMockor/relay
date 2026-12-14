import type { Rgba } from './css-color';
import { spliceStyle } from './css-splice';
import { parseDeclarations } from './css-text';
import {
  darkBackgroundAttribute,
  darkBorderAttribute,
  darkTextAttributes,
  declaresTextAttribute,
} from './dark-attributes';
import { type Backdrop, darkSurface } from './dark-colors';
import { darkDeclarations, declaresText, ownSurface } from './dark-declarations';

export interface DarkElement {
  readonly surface: Backdrop | undefined;
}

export const darkElement = (
  element: Element,
  surface: Rgba,
  inherited: Backdrop,
): DarkElement | null => {
  const declarations = parseDeclarations(element.getAttribute('style') ?? '');
  const paired =
    declaresTextAttribute(element) || (declarations !== null && declaresText(declarations));
  const attribute = darkBackgroundAttribute(element, surface, paired);
  if (declarations === null || attribute === null) {
    return null;
  }
  const block = darkDeclarations(declarations, {
    panel: surface,
    surfaces: (color) => darkSurface(color, surface, paired),
    inherited,
    attribute,
  });
  if (block === null || !spliceStyle(element, block.edits)) {
    return null;
  }
  darkBorderAttribute(element, surface);
  const own = ownSurface(block.surface, attribute);
  if (inherited === 'own' && own !== undefined) {
    return null;
  }
  return darkTextAttributes(element, own ?? inherited) ? { surface: own } : null;
};
