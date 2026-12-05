import {
  MAIL_PAPER,
  MAX_HTML_LENGTH,
  prepareMail,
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
  it('drops the mail viewport only on native', () => {
    expect(htmlOf(prepareNativeMail(VIEWPORT_MAIL, MAIL_PAPER))).not.toContain('viewport');
    expect(htmlOf(prepareMail(VIEWPORT_MAIL, MAIL_PAPER))).toContain('width=1200');
  });

  it('offers remote images for an SVG image only on native', () => {
    expect(remoteOf(prepareNativeMail(SVG_IMAGE_MAIL, MAIL_PAPER))).toBe(true);
    expect(remoteOf(prepareMail(SVG_IMAGE_MAIL, MAIL_PAPER))).toBe(false);
  });

  it('keeps the shared limits', () => {
    expect(prepareNativeMail(null, MAIL_PAPER)).toStrictEqual({ status: 'empty' });
    expect(prepareNativeMail('   ', MAIL_PAPER)).toStrictEqual({ status: 'empty' });
    expect(prepareNativeMail('a'.repeat(MAX_HTML_LENGTH + 1), MAIL_PAPER)).toStrictEqual({
      status: 'failed',
    });
  });
});
