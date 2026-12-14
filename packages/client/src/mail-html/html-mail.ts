import { withBlockedImagePlaceholders } from './blocked-images';
import { withDarkColors } from './dark-mail';
import { mailBaseStyle } from './mail-base-style';
import { DESIGNED_LOOK, type MailLook } from './mail-palette';
import { withoutInlineSchemes } from './inline-schemes';
import { withNeutralColors } from './neutral-colors';
import { isRemoteUrl, parseSrcset } from './srcset';

const REMOTE_CSS_PATTERN = /url\(\s*(?:["']\s*)?(?:https?:)?\/\//i;

const hasRemoteCandidate = (element: Element): boolean =>
  parseSrcset(element.getAttribute('srcset') ?? '').some((candidate) => isRemoteUrl(candidate.url));

const isRemoteImage = (image: Element): boolean =>
  isRemoteUrl(image.getAttribute('src') ?? '') || hasRemoteCandidate(image);

export const hasRemoteImagesIn = (document: Document, html: string): boolean =>
  [...document.querySelectorAll('img')].some(isRemoteImage) ||
  [...document.querySelectorAll('source')].some(hasRemoteCandidate) ||
  REMOTE_CSS_PATTERN.test(html);

export const hasRemoteImages = (html: string): boolean =>
  hasRemoteImagesIn(new DOMParser().parseFromString(html, 'text/html'), html);

export const mailCsp = (allowRemote: boolean): string =>
  [
    "default-src 'none'",
    `img-src data: cid:${allowRemote ? ' https: http:' : ''}`,
    "style-src 'unsafe-inline'",
    `font-src data:${allowRemote ? ' https:' : ''}`,
    "media-src 'none'",
    "script-src 'none'",
    "form-action 'none'",
  ].join('; ');

const escapeAttribute = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

export interface MailDocumentOptions {
  readonly allowRemote: boolean;
  readonly look: MailLook;
  readonly csp?: (allowRemote: boolean) => string;
}

const documentOf = (
  html: string,
  { allowRemote, look, csp = mailCsp }: MailDocumentOptions,
): string =>
  [
    `<!doctype html><html style="color-scheme:${look.palette.scheme}!important"><head><meta charset="utf-8">`,
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(csp(allowRemote))}">`,
    '<base target="_blank">',
    `<style>${mailBaseStyle(look)}</style>`,
    '</head><body>',
    html.replace(/<script\b[\s\S]*?<\/script>/gi, ''),
    '</body></html>',
  ].join('');

interface ThemedMail {
  readonly html: string;
  readonly look: MailLook;
}

const needsRewrite = ({ kind, palette }: MailLook): boolean =>
  kind === 'plain' || (kind === 'adaptive' && palette.scheme === 'dark');

const recolored = (html: string, look: MailLook): string | null => {
  if (look.kind === 'darkened') {
    return withDarkColors(html, look.palette);
  }
  return needsRewrite(look) ? withNeutralColors(html) : html;
};

const rewrite = (html: string, look: MailLook): string | null => {
  const stripped = withoutInlineSchemes(html);
  return stripped === null ? null : recolored(stripped, look);
};

const rewritten = (html: string, look: MailLook): string | null => {
  try {
    return rewrite(html, look);
  } catch {
    return null;
  }
};

const themed = (html: string, look: MailLook): ThemedMail => {
  const themedHtml = rewritten(html, look);
  return themedHtml === null ? { html, look: DESIGNED_LOOK } : { html: themedHtml, look };
};

export interface MailFrame {
  readonly page: string;
  readonly look: MailLook;
}

export const buildMailFrame = (
  html: string,
  { allowRemote, look, csp }: MailDocumentOptions,
): MailFrame => {
  const mail = themed(html, look);
  const safe = allowRemote ? mail.html : withBlockedImagePlaceholders(mail.html);
  return { page: documentOf(safe, { allowRemote, look: mail.look, csp }), look: mail.look };
};

export const buildMailDocument = (html: string, options: MailDocumentOptions): string =>
  buildMailFrame(html, options).page;
