import { describe, expect, it } from 'vitest';
import { NATIVE_DARK_PALETTE, pageRequest, readyPage } from './support/mail-page-fixture';
import { mailPageSuite } from './support/mail-page-suite';

const SECURITY_ALERT = [
  '<table width="100%" bgcolor="#ffffff"><tr><td style="color:rgba(0,0,0,0.87)">',
  'Aplikácii Relay ste povolili prístup k niektorým údajom vášho účtu Google',
  '</td></tr><tr><td><a href="https://accounts.example/aktivita" style="background-color:#4184f3;color:#ffffff;padding:10px 24px">Skontrolovať aktivitu</a></td></tr></table>',
].join('');

describe('mail.page for designed mail in the dark palette', () => {
  const suite = mailPageSuite();

  it('darkens a designed mail instead of showing it on light paper', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Bezpečnostné upozornenie',
      text: 'Bezpečnostné upozornenie',
      html: SECURITY_ALERT,
    });

    const page = readyPage(await fixture.page(pageRequest(message)));

    expect(page).toContain('<html style="color-scheme:dark!important">');
    expect(page).toContain(`html{margin:0;padding:0;background:${NATIVE_DARK_PALETTE.background};`);
    expect(page).toContain(`bgcolor="${NATIVE_DARK_PALETTE.background}"`);
    expect(page).toContain('background-color:#4184f3;color:#ffffff');
    expect(page).not.toContain('rgba(0,0,0,0.87)');
    expect(page).not.toContain('#f3f4f6');
  });
});
