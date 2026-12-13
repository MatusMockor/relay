import { buildMailDocument, classifyMail, DESIGNED_LOOK, mailLook } from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withNeutralColors } from '../src/mail-html/neutral-colors';
import { DARK } from './support/mail-fixtures';
import { renderFrame } from './support/rendered-frame';

describe('mail kind safety', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'treats the color name %s as unknown instead of crashing',
    (name) => {
      expect(classifyMail(`<p style="color:${name}">Ahoj</p>`, 'dark')).toBe('designed');
      expect(classifyMail(`<p style="background:${name}">Ahoj</p>`, 'dark')).toBe('designed');
    },
  );

  it('falls back to the light paper when classification breaks', () => {
    vi.spyOn(DOMParser.prototype, 'parseFromString').mockReturnValue(undefined as never);

    expect(mailLook('<p>Ahoj</p>', DARK)).toBe(DESIGNED_LOOK);
  });

  it('falls back to the light paper when the color rewrite breaks', () => {
    const look = mailLook('<p>Ahoj</p>', DARK);
    vi.spyOn(DOMParser.prototype, 'parseFromString').mockReturnValue(undefined as never);

    expect(look.kind).toBe('plain');
    const page = buildMailDocument('<p>Ahoj</p>', { allowRemote: true, look });

    expect(page).toContain('<html style="color-scheme:light!important">');
    expect(page).toContain('html{margin:0;padding:0;background:#f3f4f6;');
  });

  it('judges -webkit-text-fill-color like color', () => {
    const html = '<p style="color:#111;-webkit-text-fill-color:#111;font-weight:bold">A</p>';

    expect(classifyMail(html, 'dark')).toBe('plain');
    expect(withNeutralColors(html)).toContain('style=";;font-weight:bold"');
    expect(classifyMail('<p style="-webkit-text-fill-color:#000080">A</p>', 'dark')).toBe(
      'designed',
    );
  });

  it('reads an inline style with a comment before the color', () => {
    const html = '<p style="font-weight:bold;/* note */color:#111">A</p>';

    expect(classifyMail(html, 'dark')).toBe('plain');
    expect(withNeutralColors(html)).toContain('style="font-weight:bold;/* note */"');
    expect(classifyMail('<p style="/* x */color:#000080">A</p>', 'dark')).toBe('designed');
  });

  it.each([
    '<style>p{color:#111;& span{color:#222}}</style><p>A</p>',
    '<style>p{color:#111}}</style><p>A</p>',
    '<style>p{color:#111</style><p>A</p>',
    '<p style="color:#111;font-family:\'Arial">A</p>',
    '<p style="color:rgb(0,0,0">A</p>',
  ])('treats CSS it cannot parse reliably as designed: %s', (html) => {
    expect(classifyMail(html, 'dark')).toBe('designed');
  });

  it('reads braces inside strings and unquoted urls', () => {
    expect(classifyMail('<style>p{content:"{"}</style><p>A</p>', 'dark')).toBe('plain');
    expect(classifyMail('<style>p{list-style-image:url(a{b)}</style><p>A</p>', 'dark')).toBe(
      'plain',
    );
  });

  it('still reads media and keyframe groups', () => {
    const html =
      '<style>@media screen{p{color:#111}}@keyframes f{from{opacity:0}to{opacity:1}}</style><p>A</p>';

    expect(classifyMail(html, 'dark')).toBe('plain');
  });

  it('enforces the frame scheme on the root element above sender stylesheets', () => {
    const html = '<style>@layer sender{html{color-scheme:light!important}}</style><p>A</p>';
    const root = renderFrame(html, DARK).document.documentElement;

    expect(root.style.getPropertyValue('color-scheme')).toBe('dark');
    expect(root.style.getPropertyPriority('color-scheme')).toBe('important');
  });

  it('treats an escaped property name as designed', () => {
    expect(classifyMail('<p style="c\\6flor:#000">A</p>', 'dark')).toBe('designed');
  });

  it('does not let an escaped parenthesis hide a declaration', () => {
    expect(classifyMail('<p style="font-family:a\\(;color:#123456;margin:\\)">A</p>', 'dark')).toBe(
      'designed',
    );
    expect(classifyMail('<p style="font-family:a\\(;color:#000">A</p>', 'dark')).toBe('plain');
  });

  it('keeps a plain color declaration eligible for the rewrite', () => {
    expect(classifyMail('<p style="color:#000">A</p>', 'dark')).toBe('plain');
  });

  it.each(['rgba(255,0,0,.5)', 'rgb(255 0 0 / 50%)', 'rgba(0,0,0,.6)'])(
    'treats translucent text %s as designed',
    (color) => {
      expect(classifyMail(`<p style="color:${color}">A</p>`, 'dark')).toBe('designed');
    },
  );

  it('keeps opaque readable red text plain', () => {
    expect(classifyMail('<p style="color:rgba(255,0,0,1)">A</p>', 'dark')).toBe('plain');
  });
});
