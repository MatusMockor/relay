import {
  isBlankBackground,
  LINE_PROPERTY,
  lineToken,
  MUTED_COLOR,
  textColorVerdict,
} from './color-policy';
import { allEdits, deletionOf, tokenEdits } from './css-edits';
import type { CssEdit } from './css-splice';
import { type Declaration, parseDeclarations } from './css-text';

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([
  'background',
  'background-color',
  'background-image',
]);

const neutralColor = (declaration: Declaration, link: boolean): CssEdit[] | null => {
  if (link) {
    return [deletionOf(declaration)];
  }
  const verdict = textColorVerdict(declaration.value);
  if (verdict === 'foreign') {
    return null;
  }
  if (verdict === 'drop') {
    return [deletionOf(declaration)];
  }
  return verdict === 'keep' ? [] : tokenEdits(declaration, () => MUTED_COLOR);
};

const neutralDeclaration = (declaration: Declaration, link: boolean): CssEdit[] | null => {
  if (TEXT_COLORS.has(declaration.property)) {
    return neutralColor(declaration, link);
  }
  if (BACKGROUNDS.has(declaration.property)) {
    return isBlankBackground(declaration.value) ? [deletionOf(declaration)] : null;
  }
  if (!LINE_PROPERTY.test(declaration.property)) {
    return [];
  }
  return tokenEdits(declaration, lineToken) ?? [];
};

export const neutralEdits = (text: string, link: boolean): CssEdit[] | null => {
  const declarations = parseDeclarations(text);
  return declarations === null
    ? null
    : allEdits(declarations.map((declaration) => neutralDeclaration(declaration, link)));
};
