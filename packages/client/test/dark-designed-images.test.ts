import { buildMailFrame, DESIGNED_LOOK } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { darkLookOf } from './support/dark-mail';
import { DARK } from './support/mail-fixtures';

const BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';
const IMAGE = 'https://img.example/a.png';

describe('darkened designed mail with background images', () => {
  it.each([
    [
      'a white gradient in one sheet rule and dark text in another',
      '<style>.hero{background:linear-gradient(#fff, #fff)}.t{color:#111}</style><div class="hero"><p class="t">Text</p></div>',
    ],
    [
      'a sheet image even with its own text',
      `<style>.hero{background:url(${IMAGE});color:#111}</style>`,
    ],
    [
      'an inline gradient without its own text',
      '<div style="background-image:linear-gradient(#fff, #eee)"><p>Text</p></div>',
    ],
    [
      'an inline image with its own text',
      `<div style="background:#fff url(${IMAGE});color:#111"><p>Text</p></div>`,
    ],
    [
      'a gradient reset by a winning important background',
      '<p style="background-image:linear-gradient(#fff, #fff);background:#fff!important;color:#111">Text</p>',
    ],
    [
      'an inline gradient with dark text from a descendant sheet rule',
      '<style>.t{color:#111}</style><div style="background:linear-gradient(#fff, #fff);color:#111"><p class="t">Text</p></div>',
    ],
    [
      'a legacy background attribute',
      `<table background="${IMAGE}"><tr><td>Text</td></tr></table>`,
    ],
    [
      'a legacy background attribute with bgcolor and its own text',
      `<table background="${IMAGE}" bgcolor="#ffffff" style="color:#000"><tr><td>Text</td></tr></table>`,
    ],
    [
      'a legacy background attribute under an inline background color',
      `<table><tr><td background="${IMAGE}" style="background-color:#fff;color:#111">Text</td></tr></table>`,
    ],
    [
      'an inline background image over a legacy bgcolor',
      `<table><tr><td bgcolor="#ffffff" style="background-image:url(${IMAGE});color:#111">Text</td></tr></table>`,
    ],
    [
      'an image in a dark media rule',
      `<style>@media (prefers-color-scheme: dark){.hero{background-image:url(${IMAGE})}}</style>`,
    ],
  ])('keeps the paper for %s', (_name, html) => {
    expect(darkLookOf(`${BAND}${html}`)).toBe(DESIGNED_LOOK);
  });

  it('keeps the paper when recolored sheet text lands on a kept brand surface', () => {
    const html = `${BAND}<style>.t{color:#111}</style><div style="background:#4184f3;color:#fff"><span class="t">Akcia</span></div>`;

    expect(darkLookOf(html)).toBe(DESIGNED_LOOK);
    expect(darkLookOf(html.replace('class="t"', '')).kind).toBe('darkened');
  });

  it('reports the paper look a frame really used when the rewrite is refused', () => {
    const html = `${BAND}<svg width="1" height="1"></svg>`;
    const frame = buildMailFrame(html, {
      allowRemote: false,
      look: { kind: 'darkened', palette: DARK },
    });

    expect(frame.look).toBe(DESIGNED_LOOK);
  });
});
