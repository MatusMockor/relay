import { buildMailFrame, DESIGNED_LOOK } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { darkLookOf } from './support/dark-mail';
import { DARK } from './support/mail-fixtures';

const BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';

describe('darkened designed mail with background images', () => {
  it.each([
    [
      'a white gradient in one sheet rule and dark text in another',
      '<style>.hero{background:linear-gradient(#fff, #fff)}.t{color:#111}</style><div class="hero"><p class="t">Text</p></div>',
    ],
    [
      'a sheet image even with its own text',
      '<style>.hero{background:url(https://img.example/a.png);color:#111}</style>',
    ],
    [
      'an inline gradient without its own text',
      '<div style="background-image:linear-gradient(#fff, #eee)"><p>Text</p></div>',
    ],
    [
      'an inline image without its own text',
      '<div style="background:#fff url(https://img.example/a.png)"><p>Text</p></div>',
    ],
    [
      'a legacy background attribute without its own text',
      '<table background="https://img.example/a.png"><tr><td>Text</td></tr></table>',
    ],
  ])('keeps the paper for %s', (_name, html) => {
    expect(darkLookOf(`${BAND}${html}`)).toBe(DESIGNED_LOOK);
  });

  it('keeps a legacy background attribute and bgcolor that come with their own text', () => {
    const html = `${BAND}<table background="https://img.example/a.png" bgcolor="#ffffff" style="color:#000"><tr><td>Text</td></tr></table>`;
    const frame = buildMailFrame(html, { allowRemote: true, look: darkLookOf(html) });

    expect(frame.look.kind).toBe('darkened');
    expect(frame.page).toContain('bgcolor="#ffffff"');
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
