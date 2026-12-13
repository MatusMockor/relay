import { NATIVE_CLEAN_RULES } from './clean-mail-body';
import { type MailLook, mailLook, type MailLookOptions, type MailPalette } from './mail-palette';
import { hasNativeRemoteImages } from './native-remote-images';
import { hasVisibleContent, type SafeMailHtml, safeMailHtml } from './safe-mail-html';

export const MAX_HTML_LENGTH = 5_000_000;

export interface ReadyMail {
  readonly status: 'ready';
  readonly html: SafeMailHtml;
  readonly remote: boolean;
  readonly look: MailLook;
}

export type PreparedMail = ReadyMail | { readonly status: 'empty' | 'failed' };

type PrepareMail = (
  rawHtml: string | null,
  palette: MailPalette,
  options?: MailLookOptions,
) => PreparedMail;

const prepare = (rawHtml: string, palette: MailPalette, options: MailLookOptions): PreparedMail => {
  const html = safeMailHtml(rawHtml, NATIVE_CLEAN_RULES);
  if (!hasVisibleContent(html)) {
    return { status: 'empty' };
  }
  const look = mailLook(html, palette, options);
  return {
    status: 'ready',
    html,
    remote: hasNativeRemoteImages(html),
    look,
  };
};

export const prepareNativeMail: PrepareMail = (rawHtml, palette, options = {}) => {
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
    return prepare(rawHtml, palette, options);
  } catch {
    return { status: 'failed' };
  }
};
