import { type MailCleanRules, NATIVE_CLEAN_RULES, SHARED_CLEAN_RULES } from './clean-mail-body';
import { hasRemoteImages } from './html-mail';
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

interface MailProfile {
  readonly rules: MailCleanRules;
  readonly hasRemoteImages: (html: string) => boolean;
}

const SHARED_PROFILE: MailProfile = { rules: SHARED_CLEAN_RULES, hasRemoteImages };
const NATIVE_PROFILE: MailProfile = {
  rules: NATIVE_CLEAN_RULES,
  hasRemoteImages: hasNativeRemoteImages,
};

const prepare = (rawHtml: string, palette: MailPalette, profile: MailProfile): PreparedMail => {
  const html = safeMailHtml(rawHtml, profile.rules);
  if (!hasVisibleContent(html)) {
    return { status: 'empty' };
  }
  const look = mailLook(html, palette);
  return {
    status: 'ready',
    html,
    blockedPage: buildMailPage(html, { allowRemote: false, look }),
    remote: profile.hasRemoteImages(html),
    look,
  };
};

const preparing =
  (profile: MailProfile): PrepareMail =>
  (rawHtml, palette) => {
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
      return prepare(rawHtml, palette, profile);
    } catch {
      return { status: 'failed' };
    }
  };

export const prepareMail: PrepareMail = preparing(SHARED_PROFILE);

export const prepareNativeMail: PrepareMail = preparing(NATIVE_PROFILE);
