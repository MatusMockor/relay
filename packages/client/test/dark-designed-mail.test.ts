import { describe, expect, it } from 'vitest';
import {
  contrast,
  darkDocumentOf,
  darkLookOf,
  declaredIn,
  hueChannels,
  styleOf,
} from './support/dark-mail';
import { GOOGLE_SECURITY_ALERT } from './support/google-security-alert';
import { DARK, NEWSLETTER } from './support/mail-fixtures';

const PANEL = DARK.background;
const BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';
const designed = (html: string): Document => darkDocumentOf(`${BAND}${html}`);
const READABLE = 4.5;

const textColorOf = (document: Document, selector: string): string =>
  declaredIn(styleOf(document, selector), 'color');

describe('designed mail darkened for a dark theme', () => {
  it('darkens the Google security alert instead of showing it on white paper', () => {
    const document = darkDocumentOf(GOOGLE_SECURITY_ALERT);

    expect(darkLookOf(GOOGLE_SECURITY_ALERT)).toEqual({ kind: 'darkened', palette: DARK });
    expect(document.head.querySelector('style')?.textContent).toContain(
      `html{margin:0;padding:0;background:${PANEL};`,
    );
    expect(document.documentElement.getAttribute('style')).toBe('color-scheme:dark!important');
    expect(document.body.getAttribute('bgcolor')).toBe(PANEL);
  });

  it('makes the dark Google text readable on the panel', () => {
    const document = darkDocumentOf(GOOGLE_SECURITY_ALERT);

    for (const selector of ['#title', '#text', '#hint', '#footer']) {
      const color = textColorOf(document, selector);
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(color, PANEL)).toBeGreaterThanOrEqual(READABLE);
    }
  });

  it('keeps the blue button and its white label', () => {
    const style = styleOf(darkDocumentOf(GOOGLE_SECURITY_ALERT), '#button');

    expect(declaredIn(style, 'background-color')).toBe('#4184F3');
    expect(declaredIn(style, 'color')).toBe('#ffffff');
  });

  it('darkens the light card borders and leaves the images alone', () => {
    const document = darkDocumentOf(GOOGLE_SECURITY_ALERT);
    const border = declaredIn(styleOf(document, '#card'), 'border-color');

    expect(border).not.toBe('#dadce0');
    expect(contrast(border, PANEL)).toBeGreaterThan(1.3);
    expect(contrast(border, PANEL)).toBeLessThan(3);
    expect(document.querySelector('#logo')?.getAttribute('src')).toBe(
      'https://www.gstatic.com/images/branding/googlelogo/2x/googlelogo_color_74x24dp.png',
    );
  });

  it('turns a white background into the panel and black text into light text', () => {
    const document = designed(
      '<div id="a" style="background:#ffffff;color:#000000">Ahoj</div><p id="b" style="color:black">Text</p>',
    );

    expect(declaredIn(styleOf(document, '#a'), 'background')).toBe(PANEL);
    expect(contrast(textColorOf(document, '#a'), PANEL)).toBeGreaterThanOrEqual(READABLE);
    expect(contrast(textColorOf(document, '#b'), PANEL)).toBeGreaterThanOrEqual(READABLE);
  });

  it('keeps the hue of a light tint and makes it a dark surface', () => {
    const document = designed('<div id="a" style="background-color:#fef3c7">Akcia</div>');
    const tint = declaredIn(styleOf(document, '#a'), 'background-color');
    const { r, g, b } = hueChannels(tint);

    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    expect(contrast(tint, '#ffffff')).toBeGreaterThan(10);
  });

  it('keeps a mid-tone brand header with the text the sender paired with it', () => {
    const document = darkDocumentOf(
      '<div id="a" style="background:#34a853;color:#000">Akcia</div><div id="b" style="background:#1a73e8;color:#fff">Pás</div>',
    );

    expect(styleOf(document, '#a')).toBe('background:#34a853;color:#000');
    expect(styleOf(document, '#b')).toBe('background:#1a73e8;color:#fff');
  });

  it('nudges a too dark link color just enough to read on the panel', () => {
    const color = textColorOf(
      designed('<a id="a" href="https://a.example" style="color:#1a0dab">Odkaz</a>'),
      '#a',
    );
    const { r, b } = hueChannels(color);

    expect(contrast(color, PANEL)).toBeGreaterThanOrEqual(READABLE);
    expect(b).toBeGreaterThan(r);
  });

  it('keeps background images and gradients and maps only the color in a shorthand', () => {
    const document = darkDocumentOf(
      [
        '<div id="a" style="background:#ffffff url(https://img.example/hero.png) no-repeat center / cover">A</div>',
        '<div id="b" style="background-image:linear-gradient(#fff, #eee)">B</div>',
        '<div id="c" style="background:linear-gradient(90deg, #fff 0%, #ddd 100%), #fafafa">C</div>',
      ].join(''),
    );

    expect(declaredIn(styleOf(document, '#a'), 'background')).toBe(
      `${PANEL} url(https://img.example/hero.png) no-repeat center / cover`,
    );
    expect(styleOf(document, '#b')).toBe('background-image:linear-gradient(#fff, #eee)');
    expect(declaredIn(styleOf(document, '#c'), 'background')).toMatch(
      /^linear-gradient\(90deg, #fff 0%, #ddd 100%\), #[0-9a-f]{6}$/,
    );
  });

  it('remaps bgcolor and legacy text attributes', () => {
    const document = darkDocumentOf(
      '<table bgcolor="ffffff"><tr><td id="a" bgcolor="#f1f3f4"><font id="f" color="#333333">Text</font></td><td id="b" bgcolor="#1a73e8">Pás</td><td id="c" bgcolor="#1a73e8" style="color:#fff">Pás</td></tr></table>',
    );

    expect(document.querySelector('table')?.getAttribute('bgcolor')).toBe(PANEL);
    expect(
      contrast(document.querySelector('#a')?.getAttribute('bgcolor') ?? '', PANEL),
    ).toBeLessThan(1.2);
    expect(
      contrast(document.querySelector('#f')?.getAttribute('color') ?? '', PANEL),
    ).toBeGreaterThanOrEqual(READABLE);
    expect(document.querySelector('#c')?.getAttribute('bgcolor')).toBe('#1a73e8');
    const band = document.querySelector('#b')?.getAttribute('bgcolor') ?? '';
    expect(hueChannels(band).b).toBeGreaterThan(hueChannels(band).r);
    expect(contrast(band, '#ffffff')).toBeGreaterThan(7);
  });

  it('remaps style sheet rules and keeps the sender dark rules verbatim', () => {
    const sheet =
      '.card{background:#fff;color:#202124}@media (prefers-color-scheme: dark){.card{background:#202124;color:#e8eaed}}';
    const document = designed(
      `<style>${sheet}</style><div class="card" style="border:1px solid #1a73e8">A</div>`,
    );
    const css = document.body.querySelector('style')?.textContent ?? '';

    expect(css).toMatch(/^\.card\{background:#101319;color:#[0-9a-f]{6}\}@media/);
    expect(css).toContain(
      '@media (prefers-color-scheme: dark){.card{background:#202124;color:#e8eaed}}',
    );
  });

  it('darkens the newsletter fixture and keeps the blue of its band', () => {
    const document = darkDocumentOf(NEWSLETTER);
    const band = document.querySelector('table')?.getAttribute('bgcolor') ?? '';

    expect(darkLookOf(NEWSLETTER).kind).toBe('darkened');
    expect(hueChannels(band).b).toBeGreaterThan(hueChannels(band).r);
    expect(contrast(band, '#ffffff')).toBeGreaterThan(7);
    expect(document.querySelector('td[style*="92400e"]')).toBeNull();
  });
});
