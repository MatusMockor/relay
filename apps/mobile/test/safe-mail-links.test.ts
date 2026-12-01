import { describe, expect, it } from 'vitest';
import { safeMailHtml } from '../src/thread/safe-mail-html';
import { activeContent, finalDocument, unsafeLinks } from './support/mail-document';

const XLINK = 'http://www.w3.org/1999/xlink';

const linkIn = (html: string, selector = 'a, area'): Element => {
  const link = finalDocument(html).body.querySelector(selector);
  expect(link).not.toBeNull();
  return link ?? document.body;
};

const attributesOf = (element: Element) => ({
  href: element.getAttribute('href'),
  xlink: element.getAttributeNS(XLINK, 'href') ?? element.getAttribute('xlink:href'),
  target: element.getAttribute('target'),
  rel: element.getAttribute('rel'),
});

const opened = (href: string) => ({
  href,
  xlink: null,
  target: '_blank',
  rel: 'noopener noreferrer',
});

const REMOVED = { href: null, xlink: null, target: null, rel: null };

describe('links in an HTML mail', () => {
  it.each([
    ['https://relay.sk/a?b=1&amp;c=2#d', 'https://relay.sk/a?b=1&c=2#d'],
    ['http://relay.sk/', 'http://relay.sk/'],
    ['mailto:jana@firma.sk?subject=Ahoj', 'mailto:jana@firma.sk?subject=Ahoj'],
    ['HtTpS://relay.sk/Cesta', 'https://relay.sk/Cesta'],
    [' \t\n https://relay.sk/a \r\n', 'https://relay.sk/a'],
    ['&#1; https://relay.sk/a', 'https://relay.sk/a'],
    ['ht\ntps://relay.sk/a', 'https://relay.sk/a'],
    ['&#104;ttps&colon;//relay.sk/a', 'https://relay.sk/a'],
  ])('keeps %j and opens it in a new window', (href, expected) => {
    const link = linkIn(`<a href="${href}" target="_self" rel="opener">Text</a>`);
    expect(attributesOf(link)).toEqual(opened(expected));
    expect(link.textContent).toBe('Text');
  });

  it.each([
    'tel:112',
    'TEL:112',
    'sms:112',
    'facetime:jana@firma.sk',
    'relay://inbox',
    'itms-services://?action=download-manifest',
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' java\nscript:alert(1)',
    '&#1;javascript:alert(1)',
    '&#106;avascript&colon;alert(1)',
    '&#x74;el:112',
    'data:text/html,x',
    'blob:https://relay.sk/1',
    'capacitor://localhost/index.html',
    'file:///etc/hosts',
    'about:blank',
    '/inbox',
    'inbox.html',
    '?a=1',
    '//relay.sk/a',
    '\\\\relay.sk\\a',
    '#kapitola',
    '',
    'https://',
    'http://[',
    'https://a b.sk/',
    ' https://relay.sk/',
  ])('removes the address %j but keeps the text', (href) => {
    const link = linkIn(`<p><a HREF="${href}" TARGET="_top" rel="opener">Text</a></p>`);
    expect(attributesOf(link)).toEqual(REMOVED);
    expect(link.textContent).toBe('Text');
  });

  it('covers image maps and SVG links', () => {
    const map = (href: string) => `<map name="m"><area shape="default" href="${href}"></map>`;
    expect(attributesOf(linkIn(map('https://relay.sk/a')))).toEqual(opened('https://relay.sk/a'));
    expect(attributesOf(linkIn(map('tel:112')))).toEqual(REMOVED);
    const svg = (attributes: string) => `<svg><a ${attributes}><text>Text</text></a></svg>`;
    expect(attributesOf(linkIn(svg('href="https://relay.sk/a"')))).toEqual(
      opened('https://relay.sk/a'),
    );
    expect(
      attributesOf(linkIn(svg('XLINK:HREF="https://relay.sk/a" xlink:show="replace"'))),
    ).toEqual(opened('https://relay.sk/a'));
    expect(attributesOf(linkIn(svg('xlink:href="tel:112"')))).toEqual(REMOVED);
    expect(attributesOf(linkIn(svg('href="tel:112" xlink:href="https://relay.sk/"')))).toEqual(
      REMOVED,
    );
    expect(attributesOf(linkIn(svg('href="https://relay.sk/a" xlink:href="tel:112"')))).toEqual(
      opened('https://relay.sk/a'),
    );
    expect(linkIn(svg('href="tel:112"')).textContent).toBe('Text');
  });

  it('removes addresses that ignore or change the link target', () => {
    const mails = [
      '<math href="https://relay.sk/"><mi href="tel:112">x</mi></math>',
      '<math><a href="https://relay.sk/"><mi>x</mi></a></math>',
      '<math><mrow xlink:href="https://relay.sk/"><mi>x</mi></mrow></math>',
      '<math><annotation-xml encoding="text/html"><a href="tel:112">x</a></annotation-xml></math>',
      '<svg><a href="https://relay.sk/"><animate attributeName="href" to="tel:112"/>x</a></svg>',
      '<svg><a id="l" href="https://relay.sk/">x</a><set href="#l" attributeName="href" to="tel:1"/></svg>',
      '<svg><use href="data:image/svg+xml,&lt;a href=tel:112&gt;#x"/>x</svg>',
      '<svg><foreignObject><a href="relay://x">x</a></foreignObject></svg>',
    ];
    mails.forEach((html) => {
      const result = finalDocument(html);
      expect(result.body.textContent).toBe('x');
      expect(unsafeLinks(result)).toEqual([]);
      expect(activeContent(result)).toEqual([]);
    });
  });

  it('keeps drawings that refer to their own parts', () => {
    const result = finalDocument(
      '<svg><defs><path id="p" d="M0 0h9"></path></defs><use xlink:href="#p"></use></svg>',
    );
    expect(result.querySelector('use')?.getAttribute('xlink:href')).toBe('#p');
    expect(result.querySelector('path')?.getAttribute('d')).toBe('M0 0h9');
  });

  it('removes tracking, download and form addresses', () => {
    const result = finalDocument(
      '<a href="https://relay.sk/" PING="https://relay.sk/p" download="x.exe">x</a>' +
        '<button FormAction="https://relay.sk/f">y</button>',
    );
    expect(activeContent(result)).toEqual([]);
    expect(result.body.textContent).toBe('xy');
  });

  it('removes base, refresh and preloading elements wherever they are', () => {
    const html =
      '<html><head><BASE href="https://zle.sk/" target="_self">' +
      '<meta HTTP-EQUIV="&#82;efresh" content="0;url=https://zle.sk/">' +
      '<link rel="preconnect" href="https://zle.sk/"></head>' +
      '<body><p>x</p><base target="_top"><meta http-equiv="refresh" content="0"></body></html>';
    const result = finalDocument(html);
    expect(activeContent(result)).toEqual([]);
    expect(result.querySelectorAll('base')).toHaveLength(1);
    expect(result.querySelector('base')?.outerHTML).toBe('<base target="_blank">');
    expect(safeMailHtml(html)).not.toContain('zle.sk');
    expect(result.body.textContent).toBe('x');
  });
});
