import { simpleParser } from 'mailparser';
import { describe, expect, it } from 'vitest';
import { composeMime, MailparserAttachmentExtractor, MailparserMessageParser } from '../../src';
import { headerBlockOf } from '../../src/parser/header-message-id';
import { FixedClock } from '../support/infrastructure';

const LARGE = new Uint8Array(2_000_000).fill(7);

const withLargeAttachment = async (): Promise<Uint8Array> => {
  const { raw } = await composeMime({
    from: { name: 'Jana', email: 'jana@klient.sk' },
    to: [{ name: null, email: 'jan@firma.sk' }],
    cc: [],
    bcc: [],
    subject: 'Veľká príloha',
    text: 'V prílohe.',
    html: null,
    inReplyTo: null,
    references: [],
    attachments: [
      { filename: 'velka.bin', contentType: 'application/octet-stream', content: LARGE },
    ],
  });
  return new Uint8Array(raw);
};

const extractor = new MailparserAttachmentExtractor();

describe('header-only Message-ID read', () => {
  it('reads the same Message-ID as the full parser', async () => {
    const source = await withLargeAttachment();
    const parsed = await new MailparserMessageParser(new FixedClock(new Date())).parse(source);

    const messageId = await extractor.messageIdOf(source);

    expect(messageId).not.toBeNull();
    expect(messageId).toBe(parsed.messageIdHeader);
  });

  it('hands the parser only the header block, so no attachment is decoded', async () => {
    const source = await withLargeAttachment();
    const text = Buffer.from(source).toString('latin1');

    const block = headerBlockOf(source);
    const headerOnly = await simpleParser(block);
    const whole = await simpleParser(Buffer.from(source));

    expect(block.byteLength).toBe(text.indexOf('\r\n\r\n') + 4);
    expect(block.byteLength).toBeLessThan(2_000);
    expect(headerOnly.attachments).toEqual([]);
    expect(whole.attachments).toHaveLength(1);
  });

  it('reads the Message-ID of a source cut inside its attachment', async () => {
    const source = await withLargeAttachment();
    const full = await extractor.messageIdOf(source);

    const cut = await extractor.messageIdOf(source.subarray(0, 50_000));

    expect(cut).toBe(full);
  });

  it('reads a folded Message-ID from a message with bare line feeds', async () => {
    const source = new TextEncoder().encode(
      'From: a@mail.test\nMessage-ID:\n <folded@mail.test>\n\nMessage-ID: <body@mail.test>\n',
    );

    expect(await extractor.messageIdOf(source)).toBe('<folded@mail.test>');
  });

  it('returns null for a message without a Message-ID', async () => {
    const source = new TextEncoder().encode(
      'From: a@mail.test\r\n\r\nMessage-ID: <body@mail.test>',
    );

    expect(await extractor.messageIdOf(source)).toBeNull();
  });
});
