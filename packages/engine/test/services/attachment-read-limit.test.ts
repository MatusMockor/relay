import type { AttachmentId, AttachmentMeta } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { AttachmentTooLargeError, attachmentReadLimit } from '../../src';
import { deliverMail, seedAccount } from '../support/fixtures';
import { CountingMessageParser } from '../support/mail/counting-message-parser';
import { attachmentHeader } from '../support/mail/header-attachment-extractor';
import { SimpleMessageParser } from '../support/mail/simple-message-parser';
import { storedByHeader } from '../support/remote-bodies';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const ATTACHMENT_ID = 'att_big' as AttachmentId;
const LIMIT = attachmentReadLimit(1_000_000);

interface Setup {
  readonly engine: TestEngine;
  readonly parser: CountingMessageParser;
}

const smallMeta: AttachmentMeta = {
  id: ATTACHMENT_ID,
  filename: 'data.bin',
  contentType: 'application/octet-stream',
  size: 10,
  contentId: null,
  inline: false,
};

const setupWithPayload = async (payloadLength: number): Promise<Setup> => {
  const parser = new CountingMessageParser(new SimpleMessageParser());
  const engine = createTestEngine({ receivedAttachments: true, messageParser: parser });
  const { server, account } = await seedAccount(engine);
  server.parts.arrange = () => [];
  deliverMail(server, 'INBOX', {
    id: 'payload',
    headers: {
      'X-Test-Attachment-1': attachmentHeader(
        'data.bin',
        'application/octet-stream',
        'A'.repeat(payloadLength),
      ),
    },
  });
  await engine.services.sync.syncAccount(USER_ID, account.id);
  const stored = storedByHeader(engine, 'payload', 'INBOX');
  engine.db.tables.messages.set(stored.id, { ...stored, attachments: [smallMeta] });
  return { engine, parser };
};

describe('bounded attachment reads', () => {
  it('rejects a payload larger than the limit even when the metadata is small', async () => {
    const { engine } = await setupWithPayload(3_000_000);

    await expect(
      engine.services.attachments.content(USER_ID, ATTACHMENT_ID, LIMIT),
    ).rejects.toBeInstanceOf(AttachmentTooLargeError);
  });

  it('rejects decoded content over the limit without parsing the whole source', async () => {
    const { engine, parser } = await setupWithPayload(2_000_000);
    parser.calls = 0;

    const read = engine.services.attachments.content(USER_ID, ATTACHMENT_ID, LIMIT);

    await expect(read).rejects.toMatchObject({
      code: 'validation_failed',
      limitBytes: 1_000_000,
      scope: 'content',
    });
    expect(parser.calls).toBe(0);
  });

  it('rejects an oversized source before parsing', async () => {
    const { engine, parser } = await setupWithPayload(5_000_000);
    parser.calls = 0;

    const read = engine.services.attachments.content(USER_ID, ATTACHMENT_ID, LIMIT);

    await expect(read).rejects.toBeInstanceOf(AttachmentTooLargeError);
    await expect(read).rejects.toMatchObject({ scope: 'source' });
    expect(parser.calls).toBe(0);
  });

  it('reads within the limit', async () => {
    const { engine } = await setupWithPayload(100_000);

    const found = await engine.services.attachments.content(USER_ID, ATTACHMENT_ID, LIMIT);

    expect(found.content).toEqual(new TextEncoder().encode('A'.repeat(100_000)));
  });

  it('keeps the unlimited path', async () => {
    const { engine } = await setupWithPayload(3_000_000);

    const found = await engine.services.attachments.content(USER_ID, ATTACHMENT_ID);

    expect(found.content.byteLength).toBe(3_000_000);
  });

  it('checks uploaded attachments against the same limit', async () => {
    const engine = createTestEngine();
    const large = await engine.attachments.put(USER_ID, {
      filename: 'velky.bin',
      contentType: 'application/octet-stream',
      content: new Uint8Array(1_000_001),
    });
    const small = await engine.attachments.put(USER_ID, {
      filename: 'maly.bin',
      contentType: 'application/octet-stream',
      content: new Uint8Array(1_000_000),
    });

    await expect(
      engine.services.attachments.content(USER_ID, large.id, LIMIT),
    ).rejects.toBeInstanceOf(AttachmentTooLargeError);
    const found = await engine.services.attachments.content(USER_ID, small.id, LIMIT);
    expect(found.content.byteLength).toBe(1_000_000);
  });

  it('derives the source budget from the content limit', () => {
    expect(attachmentReadLimit(1_000_000)).toEqual({
      maxContentBytes: 1_000_000,
      maxSourceBytes: 2_418_576,
    });
  });
});
