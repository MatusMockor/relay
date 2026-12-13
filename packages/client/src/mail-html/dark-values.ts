import { isPaintlessToken, withoutImportant } from './color-policy';
import { colorText } from './color-text';
import { parseCssColor, type Rgba } from './css-color';
import { valueTokens } from './css-text';
import { type Backdrop, darkLine, darkSurface, darkText } from './dark-colors';

const IMAGE =
  /^(?:url|image-set|-webkit-image-set|cross-fade|(?:-webkit-|-moz-)?(?:repeating-)?(?:linear|radial|conic)-gradient)\(/i;
const PAINTED_IMAGE = /(?:url|image-set|cross-fade|element|gradient)\(/i;
const LAYOUT: ReadonlySet<string> = new Set(['round', 'space', 'text', 'border', 'padding']);
const KEYWORDS: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'currentcolor',
]);

type TokenMap = (token: string) => string | null;

const importantOf = (value: string): string =>
  withoutImportant(value) === value ? '' : '!important';

const replaced = (plain: string, tokens: readonly string[], mapped: readonly string[]): string => {
  const parts: string[] = [];
  let cursor = 0;
  tokens.forEach((token, index) => {
    const at = plain.indexOf(token, cursor);
    parts.push(plain.slice(cursor, at), mapped[index] ?? token);
    cursor = at + token.length;
  });
  parts.push(plain.slice(cursor));
  return parts.join('');
};

const mapTokens = (value: string, map: TokenMap): string | null => {
  const plain = withoutImportant(value);
  const tokens = valueTokens(plain);
  const mapped = tokens?.map(map) ?? [null];
  const kept = mapped.filter((token) => token !== null);
  if (tokens === null || kept.length < mapped.length) {
    return null;
  }
  if (kept.every((token, index) => token === tokens[index])) {
    return value;
  }
  return `${replaced(plain, tokens, kept)}${importantOf(value)}`;
};

const mappedColor = (token: string, map: (color: Rgba) => Rgba): string | null => {
  const color = parseCssColor(token);
  if (color === null) {
    return null;
  }
  const mapped = map(color);
  return mapped === color ? token : colorText(mapped);
};

const isLayoutPart = (part: string): boolean =>
  part === '' || isPaintlessToken(part) || LAYOUT.has(part.toLowerCase());

const isLayoutToken = (token: string): boolean =>
  IMAGE.test(token) || token.split('/').every(isLayoutPart);

const backgroundToken =
  (surface: Rgba, paired: boolean): TokenMap =>
  (token) => {
    if (isLayoutToken(token)) {
      return token;
    }
    return mappedColor(token, (color) => darkSurface(color, surface, paired));
  };

export const darkBackgroundValue = (value: string, surface: Rgba, paired: boolean): string | null =>
  mapTokens(value, backgroundToken(surface, paired));

export const hasImage = (value: string): boolean => PAINTED_IMAGE.test(value);

export const darkLineValue = (value: string, surface: Rgba): string =>
  mapTokens(value, (token) => mappedColor(token, (color) => darkLine(color, surface)) ?? token) ??
  value;

export const darkTextValue = (value: string, backdrop: Backdrop): string | null => {
  const plain = withoutImportant(value).trim();
  if (KEYWORDS.has(plain.toLowerCase())) {
    return value;
  }
  const mapped = mappedColor(plain, (color) => darkText(color, backdrop));
  if (mapped === null) {
    return null;
  }
  if (mapped === plain) {
    return value;
  }
  return `${mapped}${importantOf(value)}`;
};

export const solidColorIn = (value: string): Rgba | null =>
  (valueTokens(withoutImportant(value)) ?? [])
    .map(parseCssColor)
    .find((color) => color !== null && color.a >= 1) ?? null;
