import { buildMailDocument, DESIGNED_LOOK, mailLook } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { darkDocumentOf, darkLookOf } from './support/dark-mail';
import { DARK } from './support/mail-fixtures';

const BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';
const GRADIENT = 'background-image:linear-gradient(#fff, #fff)';

const SCANNER_CASES: readonly (readonly [string, string])[] = [
  [
    'a form feed inside an inline string',
    `<p style="font-family:'a&#12;b';${GRADIENT};color:#111">A</p>`,
  ],
  [
    'a form feed inside a sheet string',
    `<style>.a{content:"a\fb";${GRADIENT};color:#111}</style><p class="a">A</p>`,
  ],
  ['an unterminated inline string', `<p style="font-family:'a;${GRADIENT}&#10;;color:#111">A</p>`],
  ['an escaped selector', '<style>.brand\\;copy{color:#111}</style><p class="brand;copy">A</p>'],
  ['an escaped property name', '<p style="col\\6fr:#111">A</p>'],
  ['an escaped color value', '<p style="color:\\23 111">A</p>'],
  ['a custom property with a block', '<p style="--theme:{padding:0;color:#000;};color:#111">A</p>'],
  ['a custom property with brackets', '<p style="--theme:[a;color:#000];color:#111">A</p>'],
  ['a custom property block in a sheet', '<style>.a{--t:[a;color:#000]}</style><p class="a">A</p>'],
  ['a text color with an empty component', '<p style="color:rgb(0,,0,0)">A</p>'],
];

const BACKGROUND_CASES: readonly (readonly [string, string])[] = [
  ['currentColor', 'background:currentColor;color:#111'],
  ['a vendor keyword', 'background-color:-webkit-focus-ring-color;color:#111'],
  ['a system color', 'background:Canvas;color:#111'],
  ['revert', 'background:revert;color:#111'],
  ['a translucent color', 'background:rgba(255,255,255,0.9);color:#000'],
  ['an rgb color with an empty component', 'background:rgb(255,,255,255);color:#111'],
];

const SURFACE_CASES: readonly (readonly [string, string])[] = [
  [
    'inherited text on a kept surface',
    '<div style="background:#fff;color:#000"><span style="background:#888;color:inherit">Body</span></div>',
  ],
  [
    'a translucent surface inside a kept surface',
    '<div style="background:#1a73e8;color:#fff"><span style="background:rgba(255,255,255,0.9);color:#000">Body</span></div>',
  ],
  [
    'a recolored child surface under a kept surface',
    '<div style="background:#34a853;color:#000"><div style="background:#fff">Text</div></div>',
  ],
  [
    'a recolored sheet ancestor of a darkened tinted surface',
    '<style>.outer{color:#000}</style><div class="outer"><div style="background:#ff0">Text</div></div>',
  ],
  [
    'a sheet selector joined by a comment',
    '<style>.a/**/.b{color:#000!important}</style><div class="a b" style="background:#888;color:#fff">Text</div>',
  ],
];

describe('darkened designed mail and the CSS scanner', () => {
  it.each(SURFACE_CASES)('keeps the paper for %s', (_name, html) => {
    expect(darkLookOf(`${BAND}${html}`)).toBe(DESIGNED_LOOK);
  });

  it.each(SCANNER_CASES)('keeps the paper for %s', (_name, html) => {
    expect(darkLookOf(`${BAND}${html}`)).toBe(DESIGNED_LOOK);
  });

  it.each(SCANNER_CASES)('keeps plain treatment away from %s', (_name, html) => {
    expect(mailLook(html, DARK).kind).toBe('designed');
  });

  it.each(BACKGROUND_CASES)('keeps the paper for a background with %s', (_name, style) => {
    expect(darkLookOf(`${BAND}<p style="${style}">A</p>`)).toBe(DESIGNED_LOOK);
  });

  it('keeps the paper when an inline scheme sits next to a custom property block', () => {
    const html = '<p style="color-scheme:light;--t:{a;b}">A</p>';
    const page = buildMailDocument(html, { allowRemote: true, look: mailLook(html, DARK) });

    expect(page).toContain('<p style="color-scheme:light;--t:{a;b}">A</p>');
    expect(page).toContain('color-scheme:light!important');
  });

  it('still darkens background keywords that paint nothing', () => {
    const html = `${BAND}<p id="a" style="background:transparent none;color:#111">A</p><p style="background:inherit">B</p>`;

    expect(darkLookOf(html).kind).toBe('darkened');
    expect(darkDocumentOf(html).querySelector('#a')?.getAttribute('style')).toMatch(
      /^background:transparent none;color:#[0-9a-f]{6}$/,
    );
  });
});
