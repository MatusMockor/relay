import { describe, expect, it } from 'vitest';
import { withNeutralColors } from '../src/mail-html/neutral-colors';
import { OUTLOOK_INVITE } from './support/mail-fixtures';

const neutral = (html: string): Document =>
  new DOMParser().parseFromString(withNeutralColors(html) ?? '', 'text/html');

const styleOf = (document: Document, selector: string): string | null =>
  document.querySelector(selector)?.getAttribute('style') ?? null;

describe('neutral mail colors', () => {
  it('drops dark neutral text colors and keeps a red warning', () => {
    const document = neutral(
      '<p id="a" style="color:#242424;font-size:14px">Text</p><span id="b" style="color:#d00">Pozor</span>',
    );

    expect(styleOf(document, '#a')).toBe(';font-size:14px');
    expect(styleOf(document, '#b')).toBe('color:#d00');
  });

  it('turns grey text into the muted palette color', () => {
    const document = neutral(
      '<span id="a" style="color:#616161 !important">ID</span><font id="b" color="#888">Pätička</font>',
    );

    expect(styleOf(document, '#a')).toBe('color:var(--relay-mail-muted) !important');
    expect(document.querySelector('#b')?.hasAttribute('color')).toBe(false);
    expect(styleOf(document, '#b')).toBe('color:var(--relay-mail-muted);');
  });

  it('lets links take the palette link color', () => {
    const document = neutral(OUTLOOK_INVITE);
    const css = document.querySelector('style')?.textContent ?? '';

    expect(styleOf(document, 'a span')).toBe(';');
    expect(css).toContain('span.MsoHyperlink{mso-style-priority:99;;text-decoration:underline}');
    expect(css).toContain('a:visited{}');
    expect(css).not.toContain('color:black');
    expect(css).toContain('font-family:"Calibri",sans-serif');
  });

  it('removes white backgrounds and maps neutral borders to the palette line', () => {
    const document = neutral(
      '<table id="t" bgcolor="#FFFFFF"><tr><td id="c" style="border:solid #E1DFDD 1.0pt;background-color:white;border-left:3px solid #0078d4">A</td></tr></table>',
    );

    expect(document.querySelector('#t')?.hasAttribute('bgcolor')).toBe(false);
    expect(styleOf(document, '#c')).toBe(
      'border:solid var(--relay-mail-line) 1.0pt;;border-left:3px solid #0078d4',
    );
  });

  it('refuses a mail that brings its own colors', () => {
    const html = '<p style="color:#242424">A</p><div style="background:#1a73e8">B</div>';

    expect(withNeutralColors(html)).toBeNull();
  });
});
