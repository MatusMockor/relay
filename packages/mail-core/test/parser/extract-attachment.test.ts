import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  composeMime,
  extractAttachment,
  MailparserAttachmentExtractor,
  MailparserMessageParser,
} from '../../src';
import { FixedClock } from '../support/infrastructure';
import { fixturePath } from '../support/raw-mail';

const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x00, 0xff]);
const csvBytes = new TextEncoder().encode('suma;splatnosť\n120;piatok\n');

const MAIL = {
  from: { name: 'Jana', email: 'jana@klient.sk' },
  to: [{ name: null, email: 'jan@firma.sk' }],
  cc: [],
  bcc: [],
  subject: 'Faktúra',
  text: 'V prílohe.',
  html: null,
  inReplyTo: null,
  references: [],
};

const INLINE_PAIR = [
  'From: jana@klient.sk',
  'To: jan@firma.sk',
  'Subject: Logá',
  'MIME-Version: 1.0',
  'Content-Type: multipart/related; boundary="b"',
  '',
  '--b',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<p><img src="cid:logo-a@mail.test"><img src="cid:logo-b@mail.test"></p>',
  '--b',
  'Content-Type: image/png; name="logo.png"',
  'Content-Disposition: inline; filename="logo.png"',
  'Content-ID: <logo-a@mail.test>',
  '',
  'FIRST',
  '--b',
  'Content-Type: image/png; name="logo.png"',
  'Content-Disposition: inline; filename="logo.png"',
  'Content-ID: <logo-b@mail.test>',
  '',
  'SECOND',
  '--b--',
  '',
].join('\r\n');

const composed = () =>
  composeMime({
    ...MAIL,
    attachments: [
      { filename: 'faktúra.pdf', contentType: 'application/pdf', content: pdfBytes },
      { filename: 'rozpis.csv', contentType: 'text/csv', content: csvBytes },
    ],
  });

describe('extractAttachment', () => {
  it('returns the exact bytes in the same order as the parsed attachments', async () => {
    const { raw } = await composed();
    const source = new Uint8Array(raw);
    const parsed = await new MailparserMessageParser(new FixedClock(new Date())).parse(source);

    const first = await extractAttachment(source, 0);
    const second = await extractAttachment(source, 1);

    expect(parsed.attachments.map((attachment) => attachment.filename)).toEqual([
      'faktúra.pdf',
      'rozpis.csv',
    ]);
    expect(first).toEqual({
      filename: 'faktúra.pdf',
      contentType: 'application/pdf',
      content: pdfBytes,
    });
    expect(second?.contentType).toBe('text/csv');
    expect(new TextDecoder().decode(second?.content)).toBe('suma;splatnosť\n120;piatok\n');
  });

  it('describes every attachment in the parse order without its content', async () => {
    const { raw } = await composed();

    const metas = await new MailparserAttachmentExtractor().describe(new Uint8Array(raw));

    expect(metas).toEqual([
      { filename: 'faktúra.pdf', contentType: 'application/pdf', contentId: null },
      { filename: 'rozpis.csv', contentType: 'text/csv', contentId: null },
    ]);
  });

  it('extracts only the requested one of several large attachments', async () => {
    const large = (fill: number) => new Uint8Array(300_000).fill(fill);
    const { raw } = await composeMime({
      ...MAIL,
      attachments: [
        { filename: 'a.bin', contentType: 'application/octet-stream', content: large(1) },
        { filename: 'b.bin', contentType: 'application/octet-stream', content: large(2) },
        { filename: 'c.bin', contentType: 'application/octet-stream', content: large(3) },
      ],
    });
    const source = new Uint8Array(raw);
    const extractor = new MailparserAttachmentExtractor();

    const second = await extractor.extract(source, 1);

    expect(second?.filename).toBe('b.bin');
    expect(second?.content).toEqual(large(2));
    expect(Object.keys(second ?? {}).sort()).toEqual(['content', 'contentType', 'filename']);
  });

  it('describes inline content ids in the order of the parsed message', async () => {
    const source = new TextEncoder().encode(INLINE_PAIR);
    const parsed = await new MailparserMessageParser(new FixedClock(new Date())).parse(source);

    const metas = await new MailparserAttachmentExtractor().describe(source);
    const second = await extractAttachment(source, 1);

    expect(metas.map((meta) => meta.contentId)).toEqual(['logo-a@mail.test', 'logo-b@mail.test']);
    expect(parsed.attachments.map((attachment) => attachment.contentId)).toEqual(
      metas.map((meta) => meta.contentId),
    );
    expect(new TextDecoder().decode(second?.content)).toBe('SECOND');
  });

  it('returns null for an index without an attachment', async () => {
    const { raw } = await composed();
    const source = new Uint8Array(raw);

    expect(await extractAttachment(source, 2)).toBeNull();
    expect(await extractAttachment(source, -1)).toBeNull();
    expect(await extractAttachment(source, 0.5)).toBeNull();
  });

  it('extracts attachments of a real Gmail message', async () => {
    const source = new Uint8Array(await readFile(fixturePath('gmail-reply.eml')));

    const attachment = await extractAttachment(source, 0);

    expect(attachment).toMatchObject({ filename: 'agenda.pdf', contentType: 'application/pdf' });
    expect(attachment?.content.byteLength).toBeGreaterThan(0);
  });
});
