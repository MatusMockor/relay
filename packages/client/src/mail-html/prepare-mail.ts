import { NATIVE_CLEAN_RULES } from './clean-mail-body';
import { type MailLook, mailLook, type MailPalette } from './mail-palette';
import { buildMailPage } from './mail-page';
import { hasNativeRemoteImages } from './native-remote-images';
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

type PrepareMail = (rawHtml: string | null, palette: MailPalette) => PreparedMail;

const prepare = (rawHtml: string, palette: MailPalette): PreparedMail => {
  const html = safeMailHtml(rawHtml, NATIVE_CLEAN_RULES);
  if (!hasVisibleContent(html)) {
    return { status: 'empty' };
  }
  const look = mailLook(html, palette);
  return {
    status: 'ready',
    html,
    blockedPage: buildMailPage(html, { allowRemote: false, look }),
    remote: hasNativeRemoteImages(html),
    look,
  };
};

export const prepareNativeMail: PrepareMail = (rawHtml, palette) => {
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
