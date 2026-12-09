import {
  MAIL_PAPER,
  MAX_HTML_LENGTH,
  prepareNativeMail,
  type PreparedMail,
} from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';

const VIEWPORT_MAIL = '<meta name="viewport" content="width=1200"><p>Ahoj</p>';
const SVG_IMAGE_MAIL =
  '<p>Logo</p><svg width="10" height="10"><image href="https://cdn.example.org/a.png"></image></svg>';

const htmlOf = (mail: PreparedMail): string => (mail.status === 'ready' ? mail.html : '');

const remoteOf = (mail: PreparedMail): boolean | null =>
  mail.status === 'ready' ? mail.remote : null;

describe('native mail preparation', () => {
  it('drops the mail viewport', () => {
    const mail = prepareNativeMail(VIEWPORT_MAIL, MAIL_PAPER);
    expect(mail.status).toBe('ready');
    expect(htmlOf(mail)).toContain('<p>Ahoj</p>');
    expect(htmlOf(mail)).not.toContain('viewport');
  });

  it('offers remote images for an SVG image', () => {
    expect(remoteOf(prepareNativeMail(SVG_IMAGE_MAIL, MAIL_PAPER))).toBe(true);
  });

  it.each(['<p>&nbsp;</p><style>p{color:red}</style>', '<div> </div>', '<br>'])(
    'never prepares an empty message: %j',
    (html) => {
      expect(prepareNativeMail(html, MAIL_PAPER)).toStrictEqual({ status: 'empty' });
    },
  );

  it('keeps the shared limits', () => {
    expect(prepareNativeMail(null, MAIL_PAPER)).toStrictEqual({ status: 'empty' });
    expect(prepareNativeMail('   ', MAIL_PAPER)).toStrictEqual({ status: 'empty' });
    expect(prepareNativeMail('a'.repeat(MAX_HTML_LENGTH + 1), MAIL_PAPER)).toStrictEqual({
      status: 'failed',
    });
  });
});
