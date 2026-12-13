import type { Rgba } from './css-color';
import { parseDeclarations } from './css-text';
import {
  darkBackgroundAttribute,
  darkBorderAttribute,
  darkTextAttributes,
  declaresTextAttribute,
} from './dark-attributes';
import type { Backdrop } from './dark-colors';
import { type DarkBlock, darkDeclarations, declaresText } from './dark-declarations';

export interface DarkElement {
  readonly surface: Backdrop | undefined;
}

const darkStyle = (
  element: Element,
  surface: Rgba,
  backdrop: Backdrop,
  textElsewhere: boolean,
): DarkBlock | null => {
  const style = element.getAttribute('style');
  if (style === null) {
    return { text: '', surface: undefined };
  }
  const block = darkDeclarations(style, surface, backdrop, textElsewhere);
  if (block !== null && block.text !== style) {
    element.setAttribute('style', block.text);
  }
  return block;
};

export const darkElement = (
  element: Element,
  surface: Rgba,
  inherited: Backdrop,
): DarkElement | null => {
  const declarations = parseDeclarations(element.getAttribute('style') ?? '');
  const textAttribute = declaresTextAttribute(element);
  const paired = textAttribute || (declarations !== null && declaresText(declarations));
  const attribute = darkBackgroundAttribute(element, surface, paired);
  if (declarations === null || attribute === null) {
    return null;
  }
  darkBorderAttribute(element, surface);
  const block = darkStyle(element, surface, attribute ?? inherited, textAttribute);
  const own = block?.surface ?? attribute;
  if (block === null || !darkTextAttributes(element, own ?? inherited)) {
    return null;
  }
  return { surface: own };
};
