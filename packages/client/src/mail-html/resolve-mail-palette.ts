import { isDarkSurface } from './color-tone';
import { parseCssColor } from './css-color';
import { MAIL_PAPER, type MailColors, type MailPalette } from './mail-palette';

export const resolveMailPalette = (colors: MailColors): MailPalette => {
  const background = parseCssColor(colors.background);
  const readable = [colors.text, colors.link, colors.muted, colors.line].every(
    (value) => parseCssColor(value) !== null,
  );
  if (background === null || !readable) {
    return MAIL_PAPER;
  }
  return { ...colors, scheme: isDarkSurface(background) ? 'dark' : 'light' };
};
