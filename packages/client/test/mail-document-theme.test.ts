import { buildMailDocument, MAIL_PAPER, mailLook, type MailPalette } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { DARK, GOOGLE_CALENDAR, LIGHT, NEWSLETTER, OUTLOOK_INVITE } from './support/mail-fixtures';

const frameOf = (html: string, palette: MailPalette): Document => {
  const look = mailLook(html, palette);
  const page = buildMailDocument(html, { allowRemote: false, look });
  return new DOMParser().parseFromString(page, 'text/html');
};

const baseStyleOf = (document: Document): string =>
  document.head.querySelector('style')?.textContent ?? '';

describe('themed mail document', () => {
  it('paints a plain mail with the dark app palette', () => {
    const document = frameOf(OUTLOOK_INVITE, DARK);
    const style = baseStyleOf(document);

    expect(mailLook(OUTLOOK_INVITE, DARK)).toEqual({ kind: 'plain', palette: DARK });
    expect(style).toContain(
      'html:root:root{color-scheme:dark!important}html{margin:0;padding:0;background:#101319;',
    );
    expect(style).toContain('body{display:flow-root;margin:0;padding:16px;color:#f1f3f8;');
    expect(style).toContain('a{color:#8ea2ff;');
    expect(style).toContain('--relay-mail-muted:#9096a6');
    expect(document.body.innerHTML).not.toContain('#242424');
    expect(document.body.innerHTML).toContain('var(--relay-mail-line)');
  });

  it('keeps the light paper for a designed mail in the dark theme', () => {
    const document = frameOf(NEWSLETTER, DARK);

    expect(mailLook(NEWSLETTER, DARK)).toEqual({ kind: 'designed', palette: MAIL_PAPER });
    expect(baseStyleOf(document)).toContain(
      'html:root:root{color-scheme:light!important}html{margin:0;padding:0;background:#f3f4f6;overflow:hidden!important}',
    );
    expect(baseStyleOf(document)).toContain('color:#1b1d23;');
    expect(baseStyleOf(document)).toContain(
      'body>*{max-width:680px;margin-left:auto;margin-right:auto}',
    );
    expect(document.querySelector('table')?.getAttribute('bgcolor')).toBe('#1a73e8');
  });

  it('lets an adaptive mail apply its own dark rules on the dark app surface', () => {
    const document = frameOf(GOOGLE_CALENDAR, DARK);

    expect(mailLook(GOOGLE_CALENDAR, DARK).kind).toBe('adaptive');
    expect(baseStyleOf(document)).toContain(
      'html:root:root{color-scheme:dark!important}html{margin:0;padding:0;background:#101319;',
    );
    expect(document.body.querySelector('style')?.textContent).toContain(
      '@media (prefers-color-scheme: dark)',
    );
    expect(document.querySelector('.body-container')?.getAttribute('style')).toBe('');
  });

  it('renders an adaptive mail light in a light theme', () => {
    expect(baseStyleOf(frameOf(GOOGLE_CALENDAR, LIGHT))).toContain(
      'html:root:root{color-scheme:light!important}html{margin:0;padding:0;background:#fcfcfd;',
    );
  });
});
