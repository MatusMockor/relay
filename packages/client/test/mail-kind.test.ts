import { classifyMail } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { GOOGLE_CALENDAR, NEWSLETTER, OUTLOOK_INVITE } from './support/mail-fixtures';

describe('mail kind', () => {
  it('treats an Outlook meeting invite with neutral text, a border and links as plain', () => {
    expect(classifyMail(OUTLOOK_INVITE, 'dark')).toBe('plain');
  });

  it('treats a newsletter with its own background colors as designed', () => {
    expect(classifyMail(NEWSLETTER, 'dark')).toBe('designed');
  });

  it('treats a Google Calendar invite with dark mode rules as adaptive', () => {
    expect(classifyMail(GOOGLE_CALENDAR, 'dark')).toBe('adaptive');
  });

  it.each([
    '<meta name="color-scheme" content="light dark"><p>Ahoj</p>',
    '<meta name="supported-color-schemes" content="light dark"><p>Ahoj</p>',
    '<style>:root{color-scheme:light dark}</style><p>Ahoj</p>',
    '<div style="color-scheme: dark"><p>Ahoj</p></div>',
  ])('treats a mail that declares dark support as adaptive: %s', (html) => {
    expect(classifyMail(html, 'dark')).toBe('adaptive');
  });

  it.each([
    '<p>Ahoj</p>',
    '<p style="color:#000">Ahoj</p>',
    '<p style="color:#333 !important">Ahoj</p>',
    '<p>Pozor: <span style="color:#d00">termín sa zmenil</span></p>',
    '<table bgcolor="#ffffff" style="background:transparent none"><tr><td>Ahoj</td></tr></table>',
    '<style>body{background:#fdfdfd;color:#222}</style><p>Ahoj</p>',
    '<p style="color:inherit"><a href="https://relay.sk" style="color:#ff00aa">Odkaz</a></p>',
  ])('treats %s as plain', (html) => {
    expect(classifyMail(html, 'dark')).toBe('plain');
  });

  it.each([
    '<table><tr><td background="https://relay.sk/bg.png">Ahoj</td></tr></table>',
    '<div style="background:url(cid:bg) no-repeat">Ahoj</div>',
    '<div style="background-image:linear-gradient(#fff, #eee)">Ahoj</div>',
    '<div style="background:lightyellow">Ahoj</div>',
    '<style>.box{background-color:#fde68a}</style><div class="box">Ahoj</div>',
    '<p style="color:#000080">Tmavomodrý text</p>',
    '<span style="color:#ffffff">Skrytý text</span>',
    '<span style="color:transparent">Skrytý text</span>',
    '<p><font color="#1f497d">Podpis</font></p>',
    '<p style="color:hsl(0 0% 10%)">Neznáma farba</p>',
  ])('treats %s as designed', (html) => {
    expect(classifyMail(html, 'dark')).toBe('designed');
  });
});
