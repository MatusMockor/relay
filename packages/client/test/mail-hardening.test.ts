import { buildMailDocument, classifyMail, mailLook } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { withNeutralColors } from '../src/mail-html/neutral-colors';
import { DARK, LIGHT } from './support/mail-fixtures';

const SENDER_ROOT = '<html style="color-scheme:light!important;margin:0"><body>';

const rootStyleOf = (body: string, palette = DARK): string | null => {
  const html = `${SENDER_ROOT}${body}</body></html>`;
  const page = buildMailDocument(html, { allowRemote: true, look: mailLook(html, palette) });
  return new DOMParser().parseFromString(page, 'text/html').documentElement.getAttribute('style');
};

const sheetOf = (html: string): string =>
  new DOMParser().parseFromString(withNeutralColors(html) ?? '', 'text/html').querySelector('style')
    ?.textContent ?? '';

describe('mail hardening', () => {
  it.each([
    ['plain', '<p>Ahoj</p>', DARK],
    ['designed', '<table bgcolor="#1a73e8"><tr><td>Ahoj</td></tr></table>', DARK],
    ['adaptive', '<meta name="color-scheme" content="light dark"><p>Ahoj</p>', LIGHT],
  ])('strips a sender color scheme from the root of a %s mail', (kind, body, palette) => {
    const html = `${SENDER_ROOT}${body}</body></html>`;

    expect(mailLook(html, palette).kind).toBe(kind);
    expect(rootStyleOf(body, palette)).toBe(';margin:0');
  });

  it('strips color schemes from other inline styles too', () => {
    const html =
      '<div style="supported-color-schemes:light;color-scheme:light;padding:4px">A</div>';
    const page = buildMailDocument(html, { allowRemote: true, look: mailLook(html, DARK) });

    expect(page).toContain('<div style=";;padding:4px">A</div>');
  });

  it.each(['<svg><text fill="#111">A</text></svg>', '<p>A</p><svg viewBox="0 0 1 1"></svg>'])(
    'treats inline SVG as designed: %s',
    (html) => {
      expect(classifyMail(html, 'dark')).toBe('designed');
      expect(classifyMail(`<meta name="color-scheme" content="dark">${html}`, 'dark')).toBe(
        'designed',
      );
    },
  );

  it.each(['rgb(0 106 0 / 95%)', 'rgba(255,0,0,0.99)', '#ff0000fe'])(
    'treats a vivid color that is not fully opaque as designed: %s',
    (color) => {
      expect(classifyMail(`<p style="color:${color}">A</p>`, 'dark')).toBe('designed');
    },
  );

  it('keeps a fully opaque readable green plain', () => {
    expect(classifyMail('<p style="color:rgb(0 106 0)">A</p>', 'dark')).toBe('plain');
  });

  it('keeps comment-like text inside quoted strings', () => {
    expect(sheetOf('<style>.o::after{content:"Order /* pending */";color:#111}</style>')).toBe(
      '.o::after{content:"Order /* pending */";}',
    );
    expect(sheetOf('<style>.o{content:"a\\" /* x */";color:#111}</style>')).toBe(
      '.o{content:"a\\" /* x */";}',
    );
    expect(sheetOf("<style>.o{content:'it\\'s';/* note */color:#111}</style>")).toBe(
      ".o{content:'it\\'s';/* note */}",
    );
    expect(withNeutralColors('<p style="font-family:\'a/*b*/c\';color:#111">A</p>')).toContain(
      'style="font-family:\'a/*b*/c\';"',
    );
  });
});
