import { cleanMailBody } from './clean-mail-body';
import { withHtml5Shape } from './html5-shape';

export type SafeMailHtml = string & { readonly safeMailHtml: true };

const DOCTYPE = '<!doctype html>';
const MAX_PASSES = 5;
const BLOCKS = 'br, p, div, tr, li, h1, h2, h3, h4, h5, h6';
const VISIBLE = 'img, svg, hr, [background], [style*="url("]';
const VISIBLE_TEXT = /[^\s\u200b-\u200d\u2060]/u;
const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

const pageOf = (body: string): string => `${DOCTYPE}<html><head></head><body>${body}`;

const parse = (html: string): Document =>
  withHtml5Shape(new DOMParser().parseFromString(pageOf(html), 'text/html'));

const serialize = (document: Document): string => `${DOCTYPE}${document.documentElement.outerHTML}`;

const withoutHiddenText = ({ body }: Document): HTMLElement => {
  body.querySelectorAll('style, title').forEach((element) => {
    element.remove();
  });
  return body;
};

const textOnly = (html: string): string => {
  const document = parse(html);
  cleanMailBody(document);
  const body = withoutHiddenText(document);
  body.querySelectorAll(BLOCKS).forEach((element) => {
    element.after('\n');
  });
  const text = body.textContent.replace(/[&<>]/g, (char) => ESCAPES[char] ?? '');
  return `${pageOf(`<div style="white-space:pre-wrap">${text}</div>`)}</body></html>`;
};

const stableHtml = (html: string): string => {
  let current = html;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const document = parse(current);
    const parsed = serialize(document);
    cleanMailBody(document);
    const cleaned = serialize(document);
    if (parsed === cleaned && cleaned === current) {
      return /<script/i.test(current) ? textOnly(current) : current;
    }
    current = cleaned;
  }
  return textOnly(current);
};

export const safeMailHtml = (html: string): SafeMailHtml => stableHtml(html) as SafeMailHtml;

export const hasVisibleContent = (html: SafeMailHtml): boolean => {
  const body = withoutHiddenText(parse(html));
  return body.querySelector(VISIBLE) !== null || VISIBLE_TEXT.test(body.textContent);
};
