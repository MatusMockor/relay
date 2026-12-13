import type { Rgba } from './css-color';
import { parseDeclarations } from './css-text';
import {
  darkBackgroundAttribute,
  darkBorderAttribute,
  darkTextAttributes,
  declaresTextAttribute,
} from './dark-attributes';
import type { Backdrop } from './dark-colors';
import {
  type BlockContext,
  type DarkBlock,
  darkDeclarations,
  declaresText,
  ownSurface,
} from './dark-declarations';

export interface DarkElement {
  readonly surface: Backdrop | undefined;
}

const darkStyle = (element: Element, context: BlockContext): DarkBlock | null => {
  const style = element.getAttribute('style');
  if (style === null) {
    return { text: '', surface: undefined };
  }
  const block = darkDeclarations(style, context);
  if (block !== null && block.text !== style) {
    element.setAttribute('style', block.text);
  }
  return block;
};

const hasLegacyImage = (element: Element): boolean =>
  (element.getAttribute('background') ?? '').trim() !== '';

const attributeSurface = (
  element: Element,
  surface: Rgba,
  paired: boolean,
): Backdrop | null | undefined => {
  if (!hasLegacyImage(element)) {
    return darkBackgroundAttribute(element, surface, paired);
  }
  return paired ? 'own' : null;
};

export const darkElement = (
  element: Element,
  surface: Rgba,
  inherited: Backdrop,
): DarkElement | null => {
  const declarations = parseDeclarations(element.getAttribute('style') ?? '');
  const textElsewhere = declaresTextAttribute(element);
  const paired = textElsewhere || (declarations !== null && declaresText(declarations));
  const attribute = attributeSurface(element, surface, paired);
  if (declarations === null || attribute === null) {
    return null;
  }
  darkBorderAttribute(element, surface);
  const block = darkStyle(element, {
    surface,
    inherited,
    attribute,
    textElsewhere,
    imagesAllowed: true,
  });
  const own = block === null ? undefined : ownSurface(block.surface, attribute);
  if (block === null || !darkTextAttributes(element, own ?? inherited)) {
    return null;
  }
  return { surface: own };
};
