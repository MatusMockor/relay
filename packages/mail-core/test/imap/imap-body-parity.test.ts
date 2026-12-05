import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MailparserMessageParser } from '../../src';
import { FixedClock } from '../support/infrastructure';
import { type SectionHarness, startSectionHarness } from '../support/sections/section-harness';
import {
  attachment,
  type MimePart,
  message,
  multipart,
  part,
  text,
  utf8,
} from '../support/sections/section-mime';

const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00Z')));
const base64 = (value: string): string => Buffer.from(value, 'utf8').toString('base64');

const alternative = (plain: MimePart, html: MimePart) =>
  multipart('alternative', 'alt', [plain, html]);

const inner = message(
  alternative(text('text/plain', utf8('Vnorený text')), text('text/html', '<p>Vnorené</p>')),
  ['From: Jana <jana@partner.test>', 'Subject: Pôvodná', 'MIME-Version: 1.0'],
).toString('latin1');

const FIXTURES: Record<string, MimePart> = {
  base64: alternative(
    text('text/plain', base64('Dobrý deň, posielam ponuku.'), [
      'Content-Transfer-Encoding: base64',
    ]),
    text('text/html', base64('<p>Dobrý deň, <b>ponuka</b>.</p>'), [
      'Content-Transfer-Encoding: base64',
    ]),
  ),
  flowed: alternative(
    part(
      ['Content-Type: text/plain; charset=utf-8; format=flowed; delsp=yes'],
      utf8('Toto je dlhý riadok, ktorý po- \r\npokračuje.\r\n> citát \r\n> ďalej\r\n'),
    ),
    text('text/html', '<p>Flowed</p>'),
  ),
  related: multipart('related', 'rel', [
    text('text/html', '<p>Logo:</p><img src="cid:logo@relay">'),
    part(
      [
        'Content-Type: image/png',
        'Content-Transfer-Encoding: base64',
        'Content-ID: <logo@relay>',
        'Content-Disposition: inline',
      ],
      'iVBORw0KGgo=',
    ),
  ]),
  inlineMessage: multipart('mixed', 'fwd', [
    text('text/plain', utf8('Posielam ďalej.')),
    part(['Content-Type: message/rfc822', 'Content-Disposition: inline'], inner),
  ]),
  digest: multipart('mixed', 'dig', [
    text('text/plain', utf8('Týždenný prehľad.')),
    multipart('digest', 'items', [part([], inner), part([], inner)]),
  ]),
  quotedPrintable: alternative(
    text(
      'text/plain',
      'Dlh=C3=BD riadok s mal=C3=BDm=20\r\nkoncom a m=\r\nakk=C3=BDm zlomom.=20=20',
      ['Content-Transfer-Encoding: quoted-printable'],
    ),
    text('text/html', '<p>Mal=C3=BD =\r\nzlom</p>', [
      'Content-Transfer-Encoding: quoted-printable',
    ]),
  ),
};

describe('bounded body read parity with mailparser', () => {
  let harness: SectionHarness;

  beforeEach(async () => {
    harness = await startSectionHarness();
  });

  afterEach(async () => {
    await harness.close();
  });

  it.each(Object.entries(FIXTURES))('decodes %s like a full parse', async (_name, body) => {
    const source = message(multipart('mixed', 'outer', [body, attachment(30_000)]));
    const uid = harness.stub.add(source);

    const read = await harness.provider.fetchBodyText('INBOX', uid, {
      uidValidity: 7,
      maxBytes: 8_000,
    });
    const expected = await parser.parse(source);

    expect(read).toMatchObject({ kind: 'parts', complete: true });
    const synthetic = read?.kind === 'parts' ? read.source : new Uint8Array();
    const parsed = await parser.parse(synthetic);
    expect({ text: parsed.textBody, html: parsed.htmlBody }).toEqual({
      text: expected.textBody,
      html: expected.htmlBody,
    });
    expect(read?.bytes).toBeLessThan(8_000 + 2_000);
  });
});
