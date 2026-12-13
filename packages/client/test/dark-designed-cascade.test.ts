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

  it('maps a light yellow sheet card to the panel so child text stays readable', () => {
    const document = designed(
      '<style>.card{background:#ff0}.copy{color:#666}</style><div class="card"><p class="copy">Text</p></div>',
    );
    const css = document.body.querySelector('style')?.textContent ?? '';
    const copy = /\.copy\{color:(#[0-9a-f]{6})\}/.exec(css)?.[1] ?? '';

    expect(css).toContain(`.card{background:${PANEL}}`);
    expect(contrast(copy, PANEL)).toBeGreaterThanOrEqual(READABLE);
  });

  it.each([
    ['a mid-tone sheet surface', '.panel{background:#888}.copy{color:#000}'],
    ['a brand sheet surface with its own text', '.button{background:#1a73e8;color:#fff}'],
    ['a dark sheet surface', '.card{background-color:#202124;color:#e8eaed}'],
    ['a translucent sheet surface', '.card{background:rgba(255,255,255,0.8)}'],
  ])('keeps the paper for %s', (_name, css) => {
    expect(darkLookOf(`${BAND}<style>${css}</style><p class="copy">A</p>`)).toBe(DESIGNED_LOOK);
  });

  it('keeps the paper when recolored sheet text reaches a darkened tinted surface', () => {
    const html = `${BAND}<style>.copy{color:#666}</style><div style="background:#ff0"><p class="copy">Text</p></div>`;

    expect(darkLookOf(html)).toBe(DESIGNED_LOOK);
    expect(darkLookOf(html.replace('#ff0', '#fff')).kind).toBe('darkened');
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
