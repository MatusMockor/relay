import { isPaintlessToken, withoutImportant } from './color-policy';
import { colorText } from './color-text';
import { asciiLower } from './css-chars';
import { parseCssColor, type Rgba } from './css-color';
import { colorTokensOf, tokenEdits } from './css-edits';
import type { CssEdit } from './css-splice';
import { type Declaration, valueTokens } from './css-text';
import { type Backdrop, darkLine, darkSurface, darkText } from './dark-colors';

const LAYOUT: ReadonlySet<string> = new Set(['round', 'space', 'text', 'border', 'padding']);
const KEYWORDS: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'currentcolor',
]);

const mappedColor = (token: string, map: (color: Rgba) => Rgba): string | null => {
  const color = parseCssColor(token);
  if (color === null) {
    return null;
  }
  const mapped = map(color);
  return mapped === color ? token : colorText(mapped);
};

const isLayoutPart = (part: string): boolean =>
  part === '' || isPaintlessToken(part) || LAYOUT.has(asciiLower(part));

const isLayoutToken = (token: string): boolean => token.split('/').every(isLayoutPart);

export const darkBackgroundEdits = (
  declaration: Declaration,
  surface: Rgba,
  paired: boolean,
): CssEdit[] | null =>
  tokenEdits(declaration, (token) =>
    isLayoutToken(token)
      ? token
      : mappedColor(token, (color) => darkSurface(color, surface, paired)),
  );

export const darkLineEdits = (declaration: Declaration, surface: Rgba): CssEdit[] =>
  tokenEdits(
    declaration,
    (token) => mappedColor(token, (color) => darkLine(color, surface)) ?? token,
  ) ?? [];

export const darkTextEdits = (declaration: Declaration, backdrop: Backdrop): CssEdit[] | null => {
  if (colorTokensOf(declaration)?.length !== 1) {
    return null;
  }
  return tokenEdits(declaration, (token) =>
    KEYWORDS.has(asciiLower(token))
      ? token
      : mappedColor(token, (color) => darkText(color, backdrop)),
  );
};

export const solidColorIn = (value: string): Rgba | null =>
  (valueTokens(withoutImportant(value)) ?? [])
    .map(parseCssColor)
    .find((color) => color !== null && color.a >= 1) ?? null;
