// @vitest-environment node
import { installMailDom } from '@relay/client/mail-dom';
import {
  buildNativeMailPage,
  MAIL_PAPER,
  mailLook,
  prepareNativeMail,
  safeMailHtml,
  safeNativeMailHtml,
} from '@relay/client/mail-html';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { canonicalHtml } from '../support/canonical-html';
import { HOSTILE_MAIL_CORPUS, PARSER_BREAKOUTS } from '../support/hostile-mail-corpus';
import { newActiveCss } from '../support/active-css';
import { dangerIn, nativeDangerIn, NO_DANGER } from '../support/mail-danger';
import { GOOGLE_SECURITY_ALERT } from '../support/google-security-alert';
import { DARK, GOOGLE_CALENDAR, NEWSLETTER, OUTLOOK_INVITE } from '../support/mail-fixtures';

const FIXTURES: readonly (readonly [string, string])[] = [
  ['an Outlook invite', OUTLOOK_INVITE],
  ['a newsletter', NEWSLETTER],
  ['a Google Calendar mail', GOOGLE_CALENDAR],
  ['a remote image', '<p>Ahoj</p><img src="https://tracker.example/p.gif" width="10" height="10">'],
  ['an empty body', '<div>   </div>'],
  ...HOSTILE_MAIL_CORPUS.map(({ name, input }) => [name, input] as const),
];

const ALL_INPUTS: readonly (readonly [string, string])[] = [
  ...HOSTILE_MAIL_CORPUS.map(({ name, input }) => [name, input] as const),
  ...PARSER_BREAKOUTS.map(({ name, input }) => [name, input] as const),
];

const JSDOM_PARSER: unknown = new JSDOM('').window.DOMParser;

let linkedomParser: unknown;

const withJsdom = <T>(work: () => T): T => {
  vi.stubGlobal('DOMParser', JSDOM_PARSER);
  try {
    return work();
  } finally {
    vi.stubGlobal('DOMParser', linkedomParser);
  }
};

const summaryOf = (html: string) => {
  const prepared = prepareNativeMail(html, MAIL_PAPER);
  return prepared.status === 'ready'
    ? {
        status: prepared.status,
        remote: prepared.remote,
        blockedPage: canonicalHtml(
          buildNativeMailPage(prepared.html, { allowRemote: false, look: prepared.look }),
        ),
      }
    : { status: prepared.status };
};

const nativePages = (input: string, dark = false): string[] => {
  const html = safeNativeMailHtml(input);
  const look = dark ? mailLook(html, DARK, { darkDesigned: true }) : mailLook(html, MAIL_PAPER);
  return [false, true].map((allowRemote) => buildNativeMailPage(html, { allowRemote, look }));
};

describe('mail sanitizer under the worker DOM', () => {
  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
    linkedomParser = Reflect.get(globalThis, 'DOMParser');
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('installs a DOM parser only where none exists', () => {
    expect(linkedomParser).toBeTypeOf('function');
    const target = { DOMParser: JSDOM_PARSER };
    installMailDom(target);
    expect(target.DOMParser).toBe(JSDOM_PARSER);
  });

  it.each(HOSTILE_MAIL_CORPUS.map((mail) => [mail.name, mail] as const))(
    'sanitizes the hostile corpus the same under linkedom and jsdom: %s',
    (_name, { input, jsdom }) => {
      const output = safeMailHtml(input);
      expect(canonicalHtml(output)).toBe(canonicalHtml(jsdom));
      expect(withJsdom(() => safeMailHtml(input))).toBe(jsdom);
      expect(dangerIn(output)).toStrictEqual(NO_DANGER);
    },
  );

  it.each(ALL_INPUTS)('builds a native page with nothing live from %s', (_name, input) => {
    expect(dangerIn(safeMailHtml(input))).toStrictEqual(NO_DANGER);
    const sanitized = safeNativeMailHtml(input);
    expect(nativeDangerIn(sanitized)).toStrictEqual(NO_DANGER);
    [...nativePages(input), ...nativePages(input, true)].forEach((page) => {
      expect(nativeDangerIn(page)).toStrictEqual(NO_DANGER);
      expect(newActiveCss(sanitized, page)).toEqual([]);
    });
    withJsdom(() => nativePages(input)).forEach((page) => {
      expect(nativeDangerIn(page)).toStrictEqual(NO_DANGER);
    });
  });

  it('drops a mail viewport meta only in native preparation under both parsers', () => {
    const input = '<meta NAME=" Viewport " content="width=5000, initial-scale=8"><p>Text</p>';
    const native = '<!doctype html><html><head></head><body><p>Text</p></body></html>';

    expect(safeNativeMailHtml(input)).toBe(native);
    expect(withJsdom(() => safeNativeMailHtml(input))).toBe(native);
    expect(canonicalHtml(safeMailHtml(input))).toContain('content="width=5000, initial-scale=8"');
    expect(withJsdom(() => safeMailHtml(input))).toContain('initial-scale=8');
  });

  it('turns MathML into plain text under the worker DOM', () => {
    const output = safeMailHtml('<math><mi>x</mi><mo>+</mo><style>a<b</style></math><p>Text</p>');

    expect(output).toBe(
      '<!doctype html><html><head></head><body>x+a&lt;b<p>Text</p></body></html>',
    );
  });

  it('nests a whole mail document into the page the same way as jsdom', () => {
    const input =
      '<html lang="sk"><head><style>p{margin:0}</style></head>' +
      '<body style="background:#fafafa" bgcolor="#eeeeee"><p>Ahoj</p></body></html>';

    const pages = nativePages(input);
    const jsdomPages = withJsdom(() => nativePages(input));

    expect(pages.map(canonicalHtml)).toStrictEqual(jsdomPages.map(canonicalHtml));
    pages.forEach((page) => {
      const { document } = new JSDOM(page).window;
      expect(document.querySelectorAll('body')).toHaveLength(1);
      expect(document.body.querySelectorAll('html, head, body')).toHaveLength(0);
      expect(document.body.getAttribute('style')).toBe('background:#fafafa');
      expect(document.body.getAttribute('bgcolor')).toBe('#eeeeee');
      expect(document.body.querySelector('p')?.textContent).toBe('Ahoj');
    });
  });

  it.each(FIXTURES)('prepares %s the same under linkedom and jsdom', (_name, html) => {
    expect(summaryOf(html)).toStrictEqual(withJsdom(() => summaryOf(html)));
  });

  it('keeps an emptied style attribute under both parsers', () => {
    const input = '<p style="color:#242424">A</p><p>B</p>';
    const styled = (page: string): number =>
      new JSDOM(page).window.document.body.querySelectorAll('p[style]').length;

    expect(nativePages(input).map(styled)).toEqual([1, 1]);
    expect(withJsdom(() => nativePages(input)).map(styled)).toEqual([1, 1]);
    expect(nativePages(input)[0]).toContain('<p style=";">A</p>');
  });

  it('darkens a designed mail the same under linkedom and jsdom', () => {
    const pages = nativePages(GOOGLE_SECURITY_ALERT, true);

    expect(pages.map(canonicalHtml)).toStrictEqual(
      withJsdom(() => nativePages(GOOGLE_SECURITY_ALERT, true)).map(canonicalHtml),
    );
    expect(pages[0]).toContain(`bgcolor="${DARK.background}"`);
  });
});
