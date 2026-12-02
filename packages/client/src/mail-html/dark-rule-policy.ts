import { withoutImportant } from './color-policy';
import { isDarkSurface } from './color-tone';
import { parseCssColor } from './css-color';
import { type Declaration, parseDeclarations, valueTokens } from './css-text';

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([
  'background',
  'background-color',
  'background-image',
]);
const PAINTED_IMAGE =
  /^(?:url|image-set|(?:-webkit-)?(?:repeating-)?(?:linear|radial|conic)-gradient)\(/i;
const INHERITED: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'currentcolor',
]);

const isLightPaint = (token: string): boolean => {
  if (PAINTED_IMAGE.test(token)) {
    return true;
  }
  const color = parseCssColor(token.toLowerCase());
  return color !== null && color.a > 0 && !isDarkSurface(color);
};

const isSafeBackground = (value: string): boolean => {
  const tokens = valueTokens(withoutImportant(value));
  return tokens !== null && !tokens.some(isLightPaint);
};

const isSafeText = (value: string): boolean => {
  const plain = withoutImportant(value).trim().toLowerCase();
  if (INHERITED.has(plain)) {
    return true;
  }
  const color = parseCssColor(plain);
  return color !== null && color.a === 1 && !isDarkSurface(color);
};

const isSafeDeclaration = ({ property, value }: Declaration): boolean => {
  const name = property.toLowerCase();
  if (TEXT_COLORS.has(name)) {
    return isSafeText(value);
  }
  return !BACKGROUNDS.has(name) || isSafeBackground(value);
};

export const isSafeDarkRule = (body: string): boolean =>
  parseDeclarations(body)?.every(isSafeDeclaration) ?? false;
