import { classifyMail, type MailKind, type MailScheme } from './classify-mail';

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

export interface MailLook {
  readonly kind: MailKind;
  readonly palette: MailPalette;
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

export const mailLook = (html: string, palette: MailPalette): MailLook => {
  const kind = kindOf(html, palette.scheme);
  return kind === 'designed' ? DESIGNED_LOOK : { kind, palette };
};
