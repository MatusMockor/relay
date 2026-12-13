import {
  buildMailDocument,
  buildNativeMailPage,
  DESIGNED_LOOK,
  MAIL_PAPER,
  mailLook,
  prepareNativeMail,
} from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { DARK_DESIGNED, darkLookOf } from './support/dark-mail';
import { GOOGLE_SECURITY_ALERT } from './support/google-security-alert';
import { DARK, LIGHT, OUTLOOK_INVITE } from './support/mail-fixtures';

const BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';
const ADAPTIVE = '<meta name="color-scheme" content="light dark">';

const nativePageOf = (html: string): string => {
  const mail = prepareNativeMail(html, DARK, DARK_DESIGNED);
  expect(mail.status).toBe('ready');
  return mail.status === 'ready'
    ? buildNativeMailPage(mail.html, { allowRemote: false, look: mail.look })
    : '';
};

describe('darkened designed mail fallbacks', () => {
  it('keeps the light paper unless the app opts in', () => {
    expect(mailLook(GOOGLE_SECURITY_ALERT, DARK)).toBe(DESIGNED_LOOK);
    expect(mailLook(GOOGLE_SECURITY_ALERT, DARK, { darkDesigned: false })).toBe(DESIGNED_LOOK);
  });

  it('keeps the light paper in a light theme', () => {
    expect(darkLookOf(GOOGLE_SECURITY_ALERT, LIGHT)).toBe(DESIGNED_LOOK);
  });

  it('keeps the light paper when the palette background is not a dark surface', () => {
    expect(darkLookOf(GOOGLE_SECURITY_ALERT, { ...DARK, background: '#ffffff' })).toBe(
      DESIGNED_LOOK,
    );
  });

  it('leaves plain mail with the app palette', () => {
    expect(darkLookOf(OUTLOOK_INVITE)).toEqual({ kind: 'plain', palette: DARK });
  });

  it.each([
    ['inline SVG', '<svg width="10" height="10"><rect fill="#000"></rect></svg>'],
    ['an unknown text color', '<p style="color:hsl(0, 0%, 10%)">Text</p>'],
    ['a variable background', '<div style="background:var(--card)">Karta</div>'],
    ['an unknown bgcolor', '<table bgcolor="lightblue"><tr><td>A</td></tr></table>'],
    ['an unknown font color', '<font color="darkslategray">Podpis</font>'],
    ['an unbalanced style sheet', '<style>.a{color:#111</style><p class="a">A</p>'],
  ])('falls back to the light paper for %s', (_name, html) => {
    expect(darkLookOf(`${BAND}${html}`)).toBe(DESIGNED_LOOK);
  });

  it('builds the paper page when a darkened look meets mail it cannot rewrite', () => {
    const html = `${BAND}<svg width="10" height="10"></svg>`;
    const page = buildMailDocument(html, {
      allowRemote: false,
      look: { kind: 'darkened', palette: DARK },
    });

    expect(page).toContain('color-scheme:light!important');
    expect(page).toContain(`background:${MAIL_PAPER.background}`);
  });

  it('darkens adaptive mail whose colors the plain rewrite cannot keep', () => {
    const html = `${ADAPTIVE}${BAND}<style>@media (prefers-color-scheme: dark){.a{color:#e8eaed}}</style>`;

    expect(mailLook(html, DARK).kind).toBe('designed');
    expect(darkLookOf(html).kind).toBe('darkened');
  });

  it('builds a native page with no light surface left behind the darkened mail', () => {
    const page = nativePageOf(GOOGLE_SECURITY_ALERT);

    expect(page).toContain('<html style="color-scheme:dark!important">');
    expect(page).toContain(`html{margin:0;padding:0;background:${DARK.background};`);
    expect(page).not.toContain(MAIL_PAPER.background);
    expect(page.toLowerCase()).not.toMatch(/bgcolor="#?f{3,6}"|background(?:-color)?:\s*#f{3,6}\b/);
  });
});
