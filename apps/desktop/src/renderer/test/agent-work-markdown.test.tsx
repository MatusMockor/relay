// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_INLINE_LENGTH, BoundedLexer } from '../src/features/agent-work/markdown/BoundedLexer';
import { lexMarkdown } from '../src/features/agent-work/markdown/lex-markdown';
import { documentKeyOf, isWorkPath } from '../src/features/agent-work/links/work-path';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click } from './support/messenger';
import { inWork, resetWork, showWork } from './support/open-work';
import { paperclipDetail, workMessage, workStub } from './support/work-fixture';

const show = async (markdown: string) => {
  const { stub } = workStub(
    paperclipDetail({ entries: [workMessage({ id: 'text', markdown })], requests: [] }),
  );
  const shown = await showWork(stub, PAPERCLIP_WORK);
  const body = document.querySelector<HTMLElement>('.aw-md');
  expect(body).not.toBeNull();
  return { ...shown, body: body ?? document.body };
};

describe('text written by an agent', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('shows headings, tables, lists and code', async () => {
    const { body } = await show(
      '# Súhrn\n\n| A | B |\n| --- | ---: |\n| x | **y** |\n\n1. jeden\n2. dva\n\n```\nconst a = 1;\n```',
    );
    expect(body.querySelector('h3')?.textContent).toBe('Súhrn');
    expect(body.querySelectorAll('td')[1]?.innerHTML).toBe('<strong class="b">y</strong>');
    expect(body.querySelectorAll('ol > li')).toHaveLength(2);
    expect(body.querySelector('pre code')?.textContent).toBe('const a = 1;');
  });

  it('never turns HTML into elements', async () => {
    const { body } = await show(
      '<script>window.hacked = 1</script>\n\n<img src=x onerror="window.hacked = 1"> a <b onclick="x()">b</b>\n\n<iframe src="https://example.test"></iframe>',
    );
    expect(body.querySelectorAll('script, img, iframe, b')).toHaveLength(0);
    expect(body.textContent).toContain('<script>window.hacked = 1</script>');
    expect(window).not.toHaveProperty('hacked');
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<b>x</b>',
    'file:///etc/passwd',
    'vbscript:x',
    '//example.test/a',
    '/\\example.test/a',
  ])('leaves %s without an action', async (url) => {
    const { body, opened } = await show(`[odkaz](<${url}>)`);
    body.querySelectorAll('a, button').forEach(click);
    expect(opened).toEqual([]);
    expect(body.textContent).toContain('odkaz');
  });

  it('opens a web link outside and loads no picture by itself', async () => {
    const { body, opened } = await show(
      '[web](https://example.test/a) ![graf](https://example.test/graf.png)',
    );
    expect(body.querySelector('img')).toBeNull();
    expect(opened).toEqual([]);
    click(inWork().getByText('web'));
    expect(opened).toEqual(['https://example.test/a']);
  });

  it('drops nothing that was written', async () => {
    const { body } = await show(
      [
        '[x]: /prva\n[x]: /druha',
        '> [v]: /citat "titul"',
        '[zmluva][z] a [](https://example.test/prazdny)',
        '[z]: https://example.test/zmluva "po podpise"',
        '```ts skryté\nkód\n```',
        '| A | B |\n| --- | --- |\n| 1 | 2 | 3 navyše |',
        '| C |\n| --- |\n| a \\| b |',
      ].join('\n\n'),
    );
    [
      '[x]: /prva',
      '[x]: /druha',
      '[v]: /citat "titul"',
      'zmluva (po podpise) a https://example.test/prazdny',
      '[z]: https://example.test/zmluva "po podpise"',
      'ts skryté',
      '3 navyše',
    ].forEach((part) => {
      expect(body.textContent).toContain(part);
    });
    expect(body.querySelectorAll('table')).toHaveLength(1);
    expect(body.querySelector('td')?.textContent).toBe('a | b');
  });

  it('survives deep nesting', async () => {
    const { body } = await show(`${'> '.repeat(3000)}hlboko`);
    expect(body.textContent).toContain('hlboko');
  });

  it('reads an endless line of marks as plain text', () => {
    const line = '_a_'.repeat(MAX_INLINE_LENGTH);
    expect(new BoundedLexer().inlineTokens(line)).toHaveLength(1);
    expect(lexMarkdown(`${line}\n\n**koniec**`)).toHaveLength(2);
  });

  it('recognises the paths and documents of a source', () => {
    expect(['/UKA/issues/UKA-1', '//x', '/\\x', 'https://x', '#a'].map(isWorkPath)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(
      ['/a#document-report', '/a#document-%C5%A1', '/a#document-%', '/a#comment-1', '/a'].map(
        documentKeyOf,
      ),
    ).toEqual(['report', 'š', null, null, null]);
  });
});
