import { isPaintlessToken, withoutImportant } from './color-policy';
import { colorText } from './color-text';
import { asciiLower } from './css-chars';
import { isSystemColor, parseCssColor, type Rgba } from './css-color';
import { colorTokensOf, tokenEdits } from './css-edits';
import type { CssEdit } from './css-splice';
import { type Declaration, valueTokens } from './css-text';
import { type Backdrop, darkLine, darkText, type SurfaceMap } from './dark-colors';

const LAYOUT: ReadonlySet<string> = new Set(['round', 'space', 'text', 'border', 'padding']);
const PAINTING: ReadonlySet<string> = new Set(['currentcolor', 'revert', 'revert-layer']);
const KEYWORDS: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'currentcolor',
]);

const mappedColor = (token: string, map: (color: Rgba) => Rgba | null): string | null => {
  const color = parseCssColor(token);
  const mapped = color === null ? null : map(color);
  if (mapped === null) {
    return null;
  }
  return mapped === color ? token : colorText(mapped);
};

const isLayoutPart = (part: string): boolean => {
  const lower = asciiLower(part);
  return lower === '' || LAYOUT.has(lower) || (isPaintlessToken(lower) && !PAINTING.has(lower));
};

const isLayoutToken = (token: string): boolean => token.split('/').every(isLayoutPart);

const backgroundToken =
  (surface: SurfaceMap) =>
  (token: string): string | null => {
    const color = parseCssColor(token);
    if (isSystemColor(token) || (color !== null && color.a > 0 && color.a < 1)) {
      return null;
    }
    return isLayoutToken(token) ? token : mappedColor(token, surface);
  };

export const darkBackgroundEdits = (
  declaration: Declaration,
  surface: SurfaceMap,
): CssEdit[] | null => tokenEdits(declaration, backgroundToken(surface));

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
