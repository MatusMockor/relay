import { DESIGNED_LOOK } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import {
  backdropOf,
  contrast,
  darkDocumentOf,
  darkLookOf,
  declaredIn,
  hueChannels,
  styleOf,
} from './support/dark-mail';
import { GOOGLE_SECURITY_ALERT } from './support/google-security-alert';
import { DARK } from './support/mail-fixtures';

const PANEL = DARK.background;
const READABLE = 4.5;
const BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';
const designed = (html: string): Document => darkDocumentOf(`${BAND}${html}`);
const colorOf = (document: Document, selector: string): string =>
  declaredIn(styleOf(document, selector), 'color');

describe('darkened designed mail and the cascade', () => {
  it('reads the text against the winning important background', () => {
    const document = designed(
      '<p id="a" style="background:#fff!important;background-color:#000;color:#000">Text</p>',
    );

    const style = styleOf(document, '#a');

    expect(declaredIn(style, 'background')).toBe(`${PANEL}!important`);
    expect(contrast(colorOf(document, '#a'), backdropOf(style, PANEL))).toBeGreaterThanOrEqual(
      READABLE,
    );
  });

  it('lets a winning important background reset a gradient before reading the text', () => {
    const document = designed(
      '<p id="a" style="background-image:linear-gradient(#fff, #fff);background:#fff!important;color:#111">Text</p>',
    );
    const style = styleOf(document, '#a');

    expect(contrast(colorOf(document, '#a'), backdropOf(style, PANEL))).toBeGreaterThanOrEqual(
      READABLE,
    );
  });

  it('reads text against the ancestor when a transparent inline background overrides bgcolor', () => {
    const document = designed(
      '<table><tr><td id="a" bgcolor="#000000" style="background-color:transparent;color:#111111">Text</td></tr></table>',
    );

    expect(contrast(colorOf(document, '#a'), PANEL)).toBeGreaterThanOrEqual(READABLE);
  });

  it('keeps the sender text inside a kept surface', () => {
    const document = designed(
      '<div style="background:#1a73e8;color:#fff"><span id="s" style="color:#000">Akcia</span></div>',
    );

    expect(styleOf(document, '#s')).toBe('color:#000');
  });

  it('darkens a mid-tone sheet surface that does not set its own text', () => {
    const css =
      designed(
        '<style>.panel{background:#888}.copy{color:#000}.button{background:#1a73e8;color:#fff}</style>',
      ).body.querySelector('style')?.textContent ?? '';
    const panel = /\.panel\{background:(#[0-9a-f]{6})\}/.exec(css)?.[1] ?? '';
    const copy = /\.copy\{color:(#[0-9a-f]{6})\}/.exec(css)?.[1] ?? '';

    expect(contrast(panel, '#ffffff')).toBeGreaterThan(7);
    expect(contrast(copy, panel)).toBeGreaterThanOrEqual(READABLE);
    expect(css).toContain('.button{background:#1a73e8;color:#fff}');
  });

  it('reads a legacy text attribute against the inline background that overrides bgcolor', () => {
    const document = designed(
      '<body bgcolor="#000000" text="#000000" style="background:#ffffff"><p>Text</p></body>',
    );

    const backdrop = backdropOf(document.body.getAttribute('style') ?? '', PANEL);

    expect(contrast(document.body.getAttribute('text') ?? '', backdrop)).toBeGreaterThanOrEqual(
      READABLE,
    );
  });

  it('keeps transparent text transparent', () => {
    const style = 'color:transparent;-webkit-text-fill-color:transparent';

    expect(styleOf(designed(`<p id="a" style="${style}">Text</p>`), '#a')).toBe(style);
  });

  it('keeps the warm hue of a pastel surface', () => {
    const tint = declaredIn(
      styleOf(designed('<div id="a" style="background:#ffe8e8">Pozor</div>'), '#a'),
      'background',
    );

    expect(hueChannels(tint).r).toBeGreaterThan(hueChannels(tint).b);
  });

  it('maps the color in a background shorthand with a position and size', () => {
    const document = designed('<div id="a" style="background:none center/cover #fff">A</div>');

    expect(declaredIn(styleOf(document, '#a'), 'background')).toBe(`none center/cover ${PANEL}`);
  });

  it('darkens a dark media rule that still paints a white card', () => {
    const css =
      designed(
        '<style>@media (prefers-color-scheme: dark){.card{background-color:#fff}}</style>',
      ).body.querySelector('style')?.textContent ?? '';

    expect(css).toBe(`@media (prefers-color-scheme: dark){.card{background-color:${PANEL}}}`);
  });

  it.each([
    ['a short bare bgcolor', '<table bgcolor="fff"><tr><td>A</td></tr></table>'],
    ['a translucent bgcolor', '<table bgcolor="#ffffff80"><tr><td>A</td></tr></table>'],
  ])('keeps the paper for %s', (_name, html) => {
    expect(darkLookOf(`${BAND}${html}`)).toBe(DESIGNED_LOOK);
  });

  it('keeps the paper for a palette that is not a dark panel', () => {
    expect(darkLookOf(GOOGLE_SECURITY_ALERT, { ...DARK, background: '#7a7a7a' })).toBe(
      DESIGNED_LOOK,
    );
  });
});
