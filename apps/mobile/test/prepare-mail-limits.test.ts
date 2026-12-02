import { MAIL_PAPER } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { MAX_ATTRIBUTES } from '../src/thread/clean-mail-body';
import { MAX_HTML_LENGTH, prepareMail } from '../src/thread/prepare-mail';
import { safeMailHtml } from '../src/thread/safe-mail-html';

const LENGTH = 100_000;
const LIMIT_MS = 5_000;

const durationOf = (work: () => unknown): number => {
  const start = performance.now();
  work();
  return performance.now() - start;
};

describe('mail preparation limits', () => {
  it.each([
    ['a style element', `<style>${'<'.repeat(LENGTH)}</style><p>Ahoj</p>`],
    ['an attribute', `<p title="${'<'.repeat(LENGTH)}">Ahoj</p>`],
  ])('cleans a long run of < in %s in linear time', (_name, html) => {
    expect(
      durationOf(() => {
        expect(prepareMail(html, MAIL_PAPER).status).toBe('ready');
      }),
    ).toBeLessThan(LIMIT_MS);
  });

  it('cleans nested SVG styles once', () => {
    const depth = 256;
    const text = '&lt;x'.repeat(20_000);
    const html = `<svg>${'<style>'.repeat(depth)}${text}${'</style>'.repeat(depth)}</svg><p>Ahoj</p>`;

    expect(
      durationOf(() => {
        expect(prepareMail(html, MAIL_PAPER).status).not.toBe('empty');
      }),
    ).toBeLessThan(LIMIT_MS);
  });

  it('refuses an element with more attributes than any real mail has', () => {
    const withAttributes = (count: number, tag: string) =>
      `<${tag} ${Array.from({ length: count }, (_, index) => `data-a${String(index)}="x"`).join(' ')}>Ahoj</${tag}>`;

    expect(prepareMail(withAttributes(MAX_ATTRIBUTES, 'p'), MAIL_PAPER).status).toBe('ready');
    expect(prepareMail(withAttributes(MAX_ATTRIBUTES + 1, 'p'), MAIL_PAPER).status).toBe('failed');
    expect(prepareMail(withAttributes(MAX_ATTRIBUTES + 1, 'body'), MAIL_PAPER).status).toBe(
      'failed',
    );
    expect(prepareMail(withAttributes(MAX_ATTRIBUTES + 1, 'button'), MAIL_PAPER).status).toBe(
      'failed',
    );
  });

  it.each(['<script', '<<<script', '<<SCRIPT', '<< <<script'])(
    'still removes the start of %s from an attribute',
    (value) => {
      const html = safeMailHtml(`<p title="${value} x">Ahoj</p>`);

      expect(html).toContain('Ahoj');
      expect(html).not.toMatch(/(?:<|&lt;)script/i);
    },
  );

  it('keeps < that does not start a script', () => {
    const html = safeMailHtml('<p title="1 << 2">Ahoj</p>');
    const page = new DOMParser().parseFromString(html, 'text/html');

    expect(page.querySelector('p')?.title).toBe('1 << 2');
  });

  it('prepares a mail up to the length limit and refuses a longer one', () => {
    expect(MAX_HTML_LENGTH).toBe(5_000_000);
    expect(prepareMail(`<p>${'a'.repeat(MAX_HTML_LENGTH - 7)}</p>`, MAIL_PAPER).status).toBe(
      'ready',
    );
    expect(prepareMail(`<p>${'a'.repeat(MAX_HTML_LENGTH - 6)}</p>`, MAIL_PAPER).status).toBe(
      'failed',
    );
    expect(prepareMail(' '.repeat(MAX_HTML_LENGTH + 1), MAIL_PAPER).status).toBe('failed');
  });
});
