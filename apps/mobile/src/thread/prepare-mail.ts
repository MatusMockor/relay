import { hasRemoteImages } from '@relay/client/mail-html';
import { buildMailPage } from './mail-page';
import { hasVisibleContent, type SafeMailHtml, safeMailHtml } from './safe-mail-html';

export const MAX_HTML_LENGTH = 5_000_000;

export interface ReadyMail {
  readonly status: 'ready';
  readonly html: SafeMailHtml;
  readonly blockedPage: string;
  readonly remote: boolean;
}

export type PreparedMail = ReadyMail | { readonly status: 'empty' | 'failed' };

const prepare = (rawHtml: string): PreparedMail => {
  const html = safeMailHtml(rawHtml);
  if (!hasVisibleContent(html)) {
    return { status: 'empty' };
  }
  return {
    status: 'ready',
    html,
    blockedPage: buildMailPage(html, false),
    remote: hasRemoteImages(html),
  };
};

export const prepareMail = (rawHtml: string | null): PreparedMail => {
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
    return prepare(rawHtml);
  } catch {
    return { status: 'failed' };
  }
};
