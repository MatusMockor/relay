// @vitest-environment node
import { installMailDom } from '@relay/client/mail-dom';
import { MAIL_PAPER, prepareMail, safeMailHtml, SHOW_COMMENT } from '@relay/client/mail-html';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { canonicalHtml } from '../support/canonical-html';
import { HOSTILE_MAIL_CORPUS } from '../support/hostile-mail-corpus';
import { GOOGLE_CALENDAR, NEWSLETTER, OUTLOOK_INVITE } from '../support/mail-fixtures';

const FIXTURES: readonly (readonly [string, string])[] = [
  ['an Outlook invite', OUTLOOK_INVITE],
  ['a newsletter', NEWSLETTER],
  ['a Google Calendar mail', GOOGLE_CALENDAR],
  ['a remote image', '<p>Ahoj</p><img src="https://tracker.example/p.gif" width="10" height="10">'],
  ['an empty body', '<div>   </div>'],
  ...HOSTILE_MAIL_CORPUS.map(({ name, input }) => [name, input] as const),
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

const parse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

const commentsIn = (document: Document): number => {
  const walker = document.createTreeWalker(document, SHOW_COMMENT);
  let count = 0;
  while (walker.nextNode() !== null) {
    count += 1;
  }
  return count;
};

const dangerIn = (html: string) => {
  const document = parse(html);
  const elements = [...document.querySelectorAll('*')];
  return {
    handlers: elements.flatMap((element) =>
      [...element.attributes].map(({ name }) => name).filter((name) => /^on/i.test(name)),
    ),
    active: document.querySelectorAll('script, iframe, object, form, meta[http-equiv]').length,
    comments: commentsIn(document),
    links: elements
      .map((element) => element.getAttribute('href') ?? '')
      .filter((href) => /^(?:javascript|data):/i.test(href.trim())),
  };
};

const summaryOf = (html: string) => {
  const prepared = prepareMail(html, MAIL_PAPER);
  return prepared.status === 'ready'
    ? {
        status: prepared.status,
        remote: prepared.remote,
        blockedPage: canonicalHtml(prepared.blockedPage),
      }
    : { status: prepared.status };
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
      expect(dangerIn(output)).toStrictEqual({ handlers: [], active: 0, comments: 0, links: [] });
    },
  );

  it.each(FIXTURES)('prepares %s the same under linkedom and jsdom', (_name, html) => {
    expect(summaryOf(html)).toStrictEqual(withJsdom(() => summaryOf(html)));
  });
});
