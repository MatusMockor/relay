import { withBlockedImagePlaceholders } from './blocked-images';
import { mailBaseStyle } from './mail-base-style';
import { DESIGNED_LOOK, type MailLook } from './mail-palette';
import { withoutInlineSchemes } from './inline-schemes';
import { withNeutralColors } from './neutral-colors';
import { isRemoteUrl, parseSrcset } from './srcset';

const REMOTE_CSS_PATTERN = /url\(\s*(?:["']\s*)?(?:https?:)?\/\//i;
const IMAGE_SET_START = /image-set\(/i;
const REMOTE_IMAGE_SET_ARGUMENT = /^[^;{}]*?["']\s*(?:https?:)?\/\//i;

const hasRemoteCandidate = (element: Element): boolean =>
  parseSrcset(element.getAttribute('srcset') ?? '').some((candidate) => isRemoteUrl(candidate.url));

const isRemoteImage = (image: Element): boolean =>
  isRemoteUrl(image.getAttribute('src') ?? '') || hasRemoteCandidate(image);

const hasRemoteImageSet = (css: string): boolean =>
  css
    .split(IMAGE_SET_START)
    .slice(1)
    .some((argument) => REMOTE_IMAGE_SET_ARGUMENT.test(argument));

const SVG_IMAGE_LINKS = ['href', 'xlink:href'];

const isRemoteSvgImage = (image: Element): boolean =>
  SVG_IMAGE_LINKS.some((name) => isRemoteUrl(image.getAttribute(name) ?? ''));

const cssTextsOf = (document: Document): string[] => [
  ...[...document.querySelectorAll('style')].map((style) => style.textContent),
  ...[...document.querySelectorAll('[style]')].map(
    (element) => element.getAttribute('style') ?? '',
  ),
];

export const hasRemoteImages = (html: string): boolean => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return (
    [...document.querySelectorAll('img')].some(isRemoteImage) ||
    [...document.querySelectorAll('source')].some(hasRemoteCandidate) ||
    [...document.querySelectorAll('image')].some(isRemoteSvgImage) ||
    REMOTE_CSS_PATTERN.test(html) ||
    cssTextsOf(document).some(hasRemoteImageSet)
  );
};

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

const neutralHtml = (html: string): string | null => {
  try {
    return withNeutralColors(html);
  } catch {
    return null;
  }
};

const themed = (html: string, look: MailLook): ThemedMail => {
  const neutral = needsRewrite(look) ? neutralHtml(html) : html;
  return neutral === null ? { html, look: DESIGNED_LOOK } : { html: neutral, look };
};

export const buildMailDocument = (
  html: string,
  { allowRemote, look, csp }: MailDocumentOptions,
): string => {
  const safe = withoutInlineSchemes(allowRemote ? html : withBlockedImagePlaceholders(html));
  const mail = themed(safe, look);
  return documentOf(mail.html, { allowRemote, look: mail.look, csp });
};
