import { isPaintlessToken, withoutImportant } from './color-policy';
import { isDarkSurface } from './color-tone';
import { asciiLower, cssTrim } from './css-chars';
import { parseCssColor } from './css-color';
import { type Declaration, parseDeclarations, valueTokens } from './css-text';

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([
  'background',
  'background-color',
  'background-image',
]);
const INHERITED: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'currentcolor',
]);

const isDarkPaint = (token: string): boolean => {
  if (isPaintlessToken(token)) {
    return true;
  }
  const color = parseCssColor(token);
  return color !== null && (color.a === 0 || isDarkSurface(color));
};

const isSafeBackground = (value: string): boolean => {
  const tokens = valueTokens(withoutImportant(value));
  return tokens !== null && tokens.every(isDarkPaint);
};

const isSafeText = (value: string): boolean => {
  const plain = asciiLower(cssTrim(withoutImportant(value)));
  if (INHERITED.has(plain)) {
    return true;
  }
  const color = parseCssColor(plain);
  return color !== null && color.a === 1 && !isDarkSurface(color);
};

const isSafeDeclaration = ({ property, value }: Declaration): boolean => {
  if (TEXT_COLORS.has(property)) {
    return isSafeText(value);
  }
  return !BACKGROUNDS.has(property) || isSafeBackground(value);
};

export const isSafeDarkRule = (body: string): boolean =>
  parseDeclarations(body)?.every(isSafeDeclaration) ?? false;
