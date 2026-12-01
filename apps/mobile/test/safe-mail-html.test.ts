import { hasRemoteImages } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { safeMailHtml } from '../src/thread/safe-mail-html';
import { activeContent, finalDocument, unsafeLinks } from './support/mail-document';

const BAD = '<a href="tel:112" target="_self">zle</a>';

const expectSafe = (html: string): void => {
  [false, true].forEach((allowRemote) => {
    const result = finalDocument(html, allowRemote);
    expect(unsafeLinks(result)).toEqual([]);
    expect(activeContent(result)).toEqual([]);
    expect(result.querySelectorAll('base')).toHaveLength(1);
    expect(result.compatMode).toBe('CSS1Compat');
  });
};

const REPARSED: readonly (readonly [string, string])[] = [
  [
    'a comment after an open script in an attribute',
    `<p title="<script"></p><!--</script>">${BAD}-->`,
  ],
  [
    'a style after an open script in an attribute',
    `<p title="<script"></p><style></script>">${BAD}</style>`,
  ],
  ['an open script in a style', `<style><script</style><p title="</script></style>${BAD}"></p>`],
  ['doubled brackets before script', `<p title="<<script"></p><p title="</script>">${BAD}</p>`],
  ['a script split by a script', `<scr<script></script>ipt>x</script>${BAD}`],
  ['a tag whose name starts with script', `<script-x>x</script-x><p title="</script>">${BAD}</p>`],
  ['script in an attribute name', `<p <script="">x</p><p title="</script>">${BAD}</p>`],
  ['script in a tag name', `<b<script>x</b<script><p title="</script>">${BAD}</p>`],
  ['noscript', `<noscript><p title="</noscript>${BAD}"></p></noscript>`],
  ['noscript in the head', `<head><noscript><style></noscript>${BAD}</style></noscript></head>`],
  ['a template', `<template>${BAD}<template>${BAD}</template></template>`],
  ['a declarative shadow root', `<div><template shadowrootmode="open">${BAD}</template></div>`],
  ['an SVG template', `<svg><template>${BAD}</template></svg>`],
  ['a nested document', `<iframe srcdoc='${BAD}'></iframe><object data="x">${BAD}</object>`],
  ['a frameset', `<frameset><frame src="data:text/html,x"></frameset><noframes>${BAD}</noframes>`],
  [
    'nested forms and MathML',
    `<form><math><mtext></form><form><mglyph><style></math>${BAD}</style></mglyph></form>`,
  ],
  [
    'MathML, a table and a style',
    `<math><mtext><table><mglyph><style><!--</style><img title="--&gt;${BAD.replaceAll('"', "'")}">`,
  ],
  ['SVG with a style', `<svg></p><style><a id="</style>${BAD.replaceAll('"', "'")}">`],
  ['SVG CDATA', `<svg><desc><![CDATA[</desc>${BAD}]]></desc></svg><svg><![CDATA[><img>${BAD}]]>`],
  ['a title', `<title><a title="</title>${BAD.replaceAll('"', "'")}"></title>`],
  ['an SVG title', `<svg><title><style><a title="</style>${BAD.replaceAll('"', "'")}">`],
  ['xmp', `<xmp><p title="</xmp>${BAD.replaceAll('"', "'")}"></xmp>`],
  ['plaintext', `<svg><plaintext>${BAD}</plaintext></svg><plaintext>${BAD}`],
  ['noembed', `<noembed><p title="</noembed>${BAD.replaceAll('"', "'")}"></noembed>`],
  ['textarea', `<textarea>\n\n\n</textarea><textarea><p title="</textarea>${BAD}"></textarea>`],
  ['a select', `<select><option><svg><a href="tel:112">x</a></svg></select>${BAD}`],
  [
    'a table in a paragraph',
    `<p><table><a href="tel:112"><tr><td>${BAD}</td></tr></a></table></p>`,
  ],
  ['an unfinished tag', `${BAD}<a href="tel:112"`],
  ['an unfinished comment', `${BAD}<!-- <a href="tel:112">`],
  ['closing tags of the page', `</body></html>${BAD}<body><head>${BAD}</head>`],
];

describe('safe HTML mail', () => {
  it.each(REPARSED)('stays safe when it is parsed again: %s', (_name, html) => {
    expectSafe(html);
    const once = safeMailHtml(html);
    expect(safeMailHtml(once)).toBe(once);
  });

  it.each(REPARSED)('means the same in the final document: %s', (_name, html) => {
    const alone = new DOMParser().parseFromString(safeMailHtml(html), 'text/html');
    expect(finalDocument(html, true).body.innerHTML).toBe(alone.body.innerHTML);
  });

  it('cleans a long run of brackets without losing the formatting', () => {
    const title = `${'<'.repeat(20)}script>`;
    const paragraph = finalDocument(`<p title="${title}">Text</p>`).querySelector('p');
    expect(paragraph?.title).toBe('script>');
    expect(paragraph?.textContent).toBe('Text');
  });

  it('leaves nothing for the shared script removal to join', () => {
    REPARSED.forEach(([, html]) => {
      expect(safeMailHtml(html)).not.toMatch(/<script/i);
    });
  });

  it('removes scripts and keeps the text around them', () => {
    const result = finalDocument(
      '<p>Pred</p><script>window.zle = 1</script><SCRIPT src="https://zle.sk/a.js"></SCRIPT><p>Po</p>',
    );
    expect(result.querySelector('script')).toBeNull();
    expect(result.body.textContent).toBe('PredPo');
  });

  it('keeps styles from the head, body attributes and text in attributes', () => {
    const result = finalDocument(
      '<!doctype html><html lang="sk"><head><title>Číslo</title><style>.a > b { color: red }</style></head>' +
        '<body bgcolor="#ffffff"><p class="a" title="Značka <script> a <b>"><b>Ahoj</b> &lt;svet&gt; &amp; spol.</p></body></html>',
    );
    expect(result.body.querySelector('style')?.textContent).toBe('.a > b { color: red }');
    expect(result.body.getAttribute('bgcolor')).toBe('#ffffff');
    expect(result.querySelector('p')?.textContent).toBe('Ahoj <svet> & spol.');
    expect(result.querySelector('p')?.title).toBe('Značka script> a <b>');
    expect(result.querySelector('b')?.parentElement?.className).toBe('a');
  });

  it('keeps what noscript and object show when nothing runs', () => {
    const result = finalDocument(
      '<noscript><p>Prvý</p></noscript><object data="https://zle.sk/a"><p>Druhý</p></object>',
    );
    expect([...result.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Prvý', 'Druhý']);
    expect(activeContent(result)).toEqual([]);
  });

  it('keeps preformatted text in one step, even with many leading lines', () => {
    const result = finalDocument(`<pre>${'\n'.repeat(12)}a\n  b</pre><p><b>Text</b></p>`);
    expect(result.querySelector('pre')?.textContent.trimStart()).toBe('a\n  b');
    expect(result.querySelector('p b')?.textContent).toBe('Text');
  });

  it('keeps the nested tables and repeated links of a usual newsletter', () => {
    const html =
      '<table width="600"><tr><td><a href="https://relay.sk/a"><table><tr><td>' +
      '<a href="https://relay.sk/b"><img src="https://relay.sk/i.png" alt="Obrázok"></a>' +
      '</td></tr></table></a></td></tr></table><!--[if mso]><p>Outlook</p><![endif]-->';
    const result = finalDocument(html, true);
    expect(result.querySelector('td table td a img')?.getAttribute('alt')).toBe('Obrázok');
    expect(unsafeLinks(result)).toEqual([]);
    expect(safeMailHtml(html)).not.toContain('Outlook');
  });

  it('keeps remote images recognizable and blocked until they are allowed', () => {
    const html =
      '<picture><source srcset="https://relay.sk/b.png 2x"><img src="https://relay.sk/a.png"></picture>';
    expect(hasRemoteImages(safeMailHtml(html))).toBe(true);
    expect(finalDocument(html).body.innerHTML).not.toContain('relay.sk');
    expect(finalDocument(html, true).querySelector('img')?.getAttribute('src')).toBe(
      'https://relay.sk/a.png',
    );
    expect(hasRemoteImages(safeMailHtml('<p>Text</p>'))).toBe(false);
  });

  it('falls back to readable text when the mail cannot be made stable', () => {
    const html = `<p <script="">Dôležitý text</p><style>p { color: red }</style>${BAD}`;
    const result = finalDocument(html);
    expect(result.body.textContent).toBe('Dôležitý text\nzle');
    expect(result.body.querySelectorAll('a, p, style')).toHaveLength(0);
  });

  it('handles an empty mail', () => {
    expect(finalDocument('').body.textContent).toBe('');
    expect(safeMailHtml(safeMailHtml(''))).toBe(safeMailHtml(''));
  });
});
