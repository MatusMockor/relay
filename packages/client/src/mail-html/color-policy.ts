import { isBlankBackgroundColor, isNeutral, readsOnBothSchemes, textToneOf } from './color-tone';
import { asciiLower, cssTrim, cssTrimEnd } from './css-chars';
import { parseCssColor } from './css-color';
import { valueTokens } from './css-text';

export const MUTED_COLOR = 'var(--relay-mail-muted)';
export const LINE_COLOR = 'var(--relay-mail-line)';

export type TextColorVerdict = 'keep' | 'drop' | 'muted' | 'foreign';

const IMPORTANT = /![ \t\n\r\f]*important$/i;
const OPAQUE = 0.95;
const LENGTH = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[a-z]+|%)?$/i;
export const LINE_PROPERTY =
  /^(?:border|outline)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?$/;
const LINK_SELECTOR = /(?:^|[\s>+~,(])a(?:$|[\s>+~,):.[#])|hyperlink/i;

const INHERITED: ReadonlySet<string> = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'currentcolor',
]);

const NO_PAINT: ReadonlySet<string> = new Set([
  ...INHERITED,
  'none',
  'auto',
  'repeat',
  'no-repeat',
  'repeat-x',
  'repeat-y',
  'scroll',
  'fixed',
  'local',
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'cover',
  'contain',
  'padding-box',
  'border-box',
  'content-box',
]);

const importantAt = (value: string): number => IMPORTANT.exec(cssTrimEnd(value))?.index ?? -1;

export const withoutImportant = (value: string): string => {
  const index = importantAt(value);
  return index < 0 ? value : cssTrimEnd(value.slice(0, index));
};

export const isLinkSelector = (selector: string): boolean => LINK_SELECTOR.test(selector);

export const textColorVerdict = (value: string): TextColorVerdict => {
  const plain = asciiLower(cssTrim(withoutImportant(value)));
  if (INHERITED.has(plain)) {
    return 'keep';
  }
  const color = parseCssColor(plain);
  if (color === null || color.a < OPAQUE) {
    return 'foreign';
  }
  const tone = textToneOf(color);
  if (tone === 'dark') {
    return 'drop';
  }
  if (tone === 'mid') {
    return 'muted';
  }
  return tone === 'vivid' && color.a === 1 && readsOnBothSchemes(color) ? 'keep' : 'foreign';
};

export const isPaintlessToken = (token: string): boolean => {
  const lower = asciiLower(token);
  return NO_PAINT.has(lower) || LENGTH.test(lower);
};

const isNoPaintToken = (token: string): boolean => {
  const lower = asciiLower(token);
  if (isPaintlessToken(lower)) {
    return true;
  }
  const color = parseCssColor(lower);
  return color !== null && isBlankBackgroundColor(color);
};

export const isBlankBackground = (value: string): boolean =>
  valueTokens(withoutImportant(value))?.every(isNoPaintToken) ?? false;

export const lineToken = (token: string): string => {
  const color = parseCssColor(token);
  return color !== null && color.a > 0 && isNeutral(color) ? LINE_COLOR : token;
};
