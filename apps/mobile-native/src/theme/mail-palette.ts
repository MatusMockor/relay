import { type MailPalette, resolveMailPalette } from '@relay/client/mail-html';
import { palette } from './palette';

export const NATIVE_MAIL_PALETTE: MailPalette = resolveMailPalette({
  background: palette.panel,
  text: palette.fg2,
  link: palette.accent,
  muted: palette.muted,
  line: palette.line,
});
