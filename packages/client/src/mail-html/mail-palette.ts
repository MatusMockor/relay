import { classifyMail, type MailKind, type MailScheme } from './classify-mail';
import { withDarkColors } from './dark-mail';

export interface MailColors {
  readonly background: string;
  readonly text: string;
  readonly link: string;
  readonly muted: string;
  readonly line: string;
}

export interface MailPalette extends MailColors {
  readonly scheme: MailScheme;
}

export type MailLookKind = MailKind | 'darkened';

export interface MailLook {
  readonly kind: MailLookKind;
  readonly palette: MailPalette;
}

export interface MailLookOptions {
  readonly darkDesigned?: boolean;
}

export const MAIL_PAPER: MailPalette = {
  scheme: 'light',
  background: '#f3f4f6',
  text: '#1b1d23',
  link: '#3d4fc7',
  muted: '#5b6170',
  line: '#dadde4',
};

export const DESIGNED_LOOK: MailLook = { kind: 'designed', palette: MAIL_PAPER };

const kindOf = (html: string, scheme: MailScheme): MailKind => {
  try {
    return classifyMail(html, scheme);
  } catch {
    return 'designed';
  }
};

const darkens = (html: string, palette: MailPalette): boolean => {
  try {
    return withDarkColors(html, palette) !== null;
  } catch {
    return false;
  }
};

const designedLook = (html: string, palette: MailPalette, options: MailLookOptions): MailLook =>
  options.darkDesigned === true && palette.scheme === 'dark' && darkens(html, palette)
    ? { kind: 'darkened', palette }
    : DESIGNED_LOOK;

export const mailLook = (
  html: string,
  palette: MailPalette,
  options: MailLookOptions = {},
): MailLook => {
  const kind = kindOf(html, palette.scheme);
  return kind === 'designed' ? designedLook(html, palette, options) : { kind, palette };
};
