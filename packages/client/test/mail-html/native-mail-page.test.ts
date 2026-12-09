import {
  buildMailPage,
  buildNativeMailPage,
  MAIL_PAPER,
  mailLook,
  NATIVE_HEIGHT_STYLE,
  safeMailHtml,
  safeNativeMailHtml,
} from '@relay/client/mail-html';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const STRETCHED =
  '<html><head><style>html,body{height:100%;min-height:100vh}</style></head>' +
  '<body style="height:100%;min-height:100vh"><p>Ahoj</p></body></html>';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

const VIEWPORT_PICTURE =
  `<picture><source media="(min-height:500px)" srcset="${PIXEL}">` +
  `<source media="(max-height:499px)" srcset="${PIXEL}"><img src="${PIXEL}" alt="Obrázok"></picture>`;

const pagesOf = (input: string) => {
  const native = safeNativeMailHtml(input);
  const shared = safeMailHtml(input);
  return {
    native: buildNativeMailPage(native, {
      allowRemote: false,
      look: mailLook(native, MAIL_PAPER),
    }),
    shared: buildMailPage(shared, { allowRemote: false, look: mailLook(shared, MAIL_PAPER) }),
  };
};

interface HeightDeclaration {
  readonly value: string;
  readonly important: boolean;
}

const PROPERTIES = ['height', 'min-height'];

const declarationsOf = (style: CSSStyleDeclaration): HeightDeclaration[] =>
  PROPERTIES.filter((name) => style.getPropertyValue(name) !== '').map((name) => ({
    value: `${name}:${style.getPropertyValue(name)}`,
    important: style.getPropertyPriority(name) === 'important',
  }));

const heightRulesFor = (page: string, pick: (document: Document) => Element) => {
  const { window } = new JSDOM(page);
  const element = pick(window.document);
  const rules = [...window.document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => rule instanceof window.CSSStyleRule)
    .filter((rule) => element.matches(rule.selectorText));
  return [
    ...rules.flatMap((rule) => declarationsOf(rule.style)),
    ...(element instanceof window.HTMLElement ? declarationsOf(element.style) : []),
  ];
};

const TEXT_SIZE_RULE =
  'html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}';

const headRulesOf = (page: string): (string | null)[] =>
  [...new JSDOM(page).window.document.head.querySelectorAll('style')].map(
    ({ textContent }) => textContent,
  );

const viewportsOf = (page: string): string[] =>
  [...new JSDOM(page).window.document.querySelectorAll('meta[name="viewport"]')].map(
    (meta) => meta.getAttribute('content') ?? '',
  );

describe('native mail page', () => {
  it('lays the page out at the device width, not a desktop width', () => {
    const { native, shared } = pagesOf(
      '<html><head><meta name="viewport" content="width=1200"></head><body><p>Ahoj</p></body></html>',
    );

    expect(viewportsOf(native)).toEqual(['width=device-width, initial-scale=1']);
    expect(viewportsOf(shared)).toEqual(['width=1200']);
  });

  it('ranks the forced content height above a stretched mail in the cascade', () => {
    const { native } = pagesOf(STRETCHED);

    [(document: Document) => document.documentElement, (document: Document) => document.body]
      .map((pick) => heightRulesFor(native, pick))
      .forEach((declarations) => {
        expect(declarations).toContainEqual({ value: 'height:auto', important: true });
        expect(declarations).toContainEqual({ value: 'min-height:0', important: true });
        expect(declarations.filter(({ value }) => value.includes('100'))).not.toHaveLength(0);
        expect(
          declarations.filter(({ important, value }) => important && value.includes('100')),
        ).toEqual([]);
      });
  });

  it('keeps iOS from enlarging the text, before and after consent', () => {
    const htmlBody = '<style>html{color:red}</style><p>Ahoj</p><img src="https://relay.sk/a.png">';
    const native = safeNativeMailHtml(htmlBody);
    const shared = safeMailHtml(htmlBody);
    const pages = [false, true].flatMap((allowRemote) => [
      buildNativeMailPage(native, { allowRemote, look: mailLook(native, MAIL_PAPER) }),
      buildMailPage(shared, { allowRemote, look: mailLook(shared, MAIL_PAPER) }),
    ]);

    expect(pages).toHaveLength(4);
    pages.forEach((page) => {
      expect(headRulesOf(page)).toContain(TEXT_SIZE_RULE);
    });
  });

  it('adds the height rule only to the native page', () => {
    const { native, shared } = pagesOf(STRETCHED);

    expect(native).toContain(NATIVE_HEIGHT_STYLE);
    expect(shared).not.toContain(NATIVE_HEIGHT_STYLE);
  });

  it('keeps a picture whose source depends on the viewport height, so the view settler must stop it', () => {
    const { native } = pagesOf(VIEWPORT_PICTURE);
    const { document } = new JSDOM(native).window;

    expect(
      [...document.querySelectorAll('picture source')].map((source) => ({
        media: source.getAttribute('media'),
        srcset: source.getAttribute('srcset'),
      })),
    ).toStrictEqual([
      { media: '(min-height:500px)', srcset: PIXEL },
      { media: '(max-height:499px)', srcset: PIXEL },
    ]);
  });
});
