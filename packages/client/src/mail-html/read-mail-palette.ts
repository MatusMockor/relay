import type { MailColors, MailPalette } from './mail-palette';
import { resolveMailPalette } from './resolve-mail-palette';

export type MailPaletteTokens = Readonly<Record<keyof MailColors, string>>;

export const readMailPalette = (
  style: Pick<CSSStyleDeclaration, 'getPropertyValue'>,
  tokens: MailPaletteTokens,
): MailPalette => {
  const read = (key: keyof MailColors): string => style.getPropertyValue(tokens[key]).trim();
  return resolveMailPalette({
    background: read('background'),
    text: read('text'),
    link: read('link'),
    muted: read('muted'),
    line: read('line'),
  });
};
