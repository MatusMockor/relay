import {
  buildMailPage,
  buildNativeMailPage,
  MAIL_PAPER,
  mailLook,
  NATIVE_HEIGHT_STYLE,
  safeMailHtml,
} from '@relay/client/mail-html';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const STRETCHED =
  '<html><head><style>html,body{height:100%;min-height:100vh}</style></head>' +
  '<body style="height:100%;min-height:100vh"><p>Ahoj</p></body></html>';

const pagesOf = (input: string) => {
  const html = safeMailHtml(input);
  const look = mailLook(html, MAIL_PAPER);
  return {
    native: buildNativeMailPage(html, { allowRemote: false, look }),
    shared: buildMailPage(html, { allowRemote: false, look }),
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

describe('native mail page', () => {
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

  it('adds the height rule only to the native page', () => {
    const { native, shared } = pagesOf(STRETCHED);

    expect(native).toContain(NATIVE_HEIGHT_STYLE);
    expect(shared).not.toContain(NATIVE_HEIGHT_STYLE);
  });
});
