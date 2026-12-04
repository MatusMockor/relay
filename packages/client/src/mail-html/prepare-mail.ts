import { hasRemoteImages } from './html-mail';
import { type MailLook, mailLook, type MailPalette } from './mail-palette';
import { buildMailPage } from './mail-page';
import { hasVisibleContent, type SafeMailHtml, safeMailHtml } from './safe-mail-html';

export const MAX_HTML_LENGTH = 5_000_000;

export interface ReadyMail {
  readonly status: 'ready';
  readonly html: SafeMailHtml;
  readonly blockedPage: string;
  readonly remote: boolean;
  readonly look: MailLook;
}

export type PreparedMail = ReadyMail | { readonly status: 'empty' | 'failed' };

const prepare = (rawHtml: string, palette: MailPalette): PreparedMail => {
  const html = safeMailHtml(rawHtml);
  if (!hasVisibleContent(html)) {
    return { status: 'empty' };
  }
  const look = mailLook(html, palette);
  return {
    status: 'ready',
    html,
    blockedPage: buildMailPage(html, { allowRemote: false, look }),
    remote: hasRemoteImages(html),
    look,
  };
};

export const prepareMail = (rawHtml: string | null, palette: MailPalette): PreparedMail => {
  if (rawHtml === null) {
    return { status: 'empty' };
  }
  if (rawHtml.length > MAX_HTML_LENGTH) {
    return { status: 'failed' };
  }
  if (rawHtml.trim() === '') {
    return { status: 'empty' };
  }
  try {
    return prepare(rawHtml, palette);
  } catch {
    return { status: 'failed' };
  }
};
