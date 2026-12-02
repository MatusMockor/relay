import { isDarkSurface } from './color-tone';
import { parseCssColor } from './css-color';
import { MAIL_PAPER, type MailColors, type MailPalette } from './mail-palette';

export type MailPaletteTokens = Readonly<Record<keyof MailColors, string>>;

export const readMailPalette = (
  style: Pick<CSSStyleDeclaration, 'getPropertyValue'>,
  tokens: MailPaletteTokens,
): MailPalette => {
  const read = (key: keyof MailColors): string => style.getPropertyValue(tokens[key]).trim();
  const colors: MailColors = {
    background: read('background'),
    text: read('text'),
    link: read('link'),
    muted: read('muted'),
    line: read('line'),
  };
  const background = parseCssColor(colors.background);
  const readable = [colors.text, colors.link, colors.muted, colors.line].every(
    (value) => parseCssColor(value) !== null,
  );
  if (background === null || !readable) {
    return MAIL_PAPER;
  }
  return { ...colors, scheme: isDarkSurface(background) ? 'dark' : 'light' };
};
