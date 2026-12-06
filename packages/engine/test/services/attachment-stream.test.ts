import type { AttachmentId, AttachmentMeta } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { type AttachmentChunkSink, attachmentReadLimit, NotFoundError } from '../../src';
import { deliverMail, seedAccount } from '../support/fixtures';
import { attachmentHeader } from '../support/mail/header-attachment-extractor';
import type { FakeMailServer } from '../support/mail/fake-mail-server';
import { storedByHeader } from '../support/remote-bodies';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const ATTACHMENT_ID = 'att_stream' as AttachmentId;
const LIMIT = attachmentReadLimit(1_000_000);

interface Setup {
  readonly engine: TestEngine;
  readonly server: FakeMailServer;
}

interface Collected {
  readonly chunks: Uint8Array[];
  readonly sink: AttachmentChunkSink;
  joined(): string;
}

const collected = (): Collected => {
  const chunks: Uint8Array[] = [];
  return {
    chunks,
    sink: (chunk) => {
      chunks.push(new Uint8Array(chunk));
      return Promise.resolve();
    },
    joined: () => chunks.map((chunk) => new TextDecoder().decode(chunk)).join(''),
  };
};

const meta: AttachmentMeta = {
  id: ATTACHMENT_ID,
  filename: 'zmluva.pdf',
  contentType: 'application/pdf',
  size: 10,
  contentId: null,
  inline: false,
};

const setup = async (content: string): Promise<Setup> => {
  const engine = createTestEngine({ receivedAttachments: true });
  const { server, account } = await seedAccount(engine);
  deliverMail(server, 'INBOX', {
    id: 'stream',
    headers: { 'X-Test-Attachment-1': attachmentHeader('zmluva.pdf', 'application/pdf', content) },
  });
  await engine.services.sync.syncAccount(USER_ID, account.id);
  const message = storedByHeader(engine, 'stream', 'INBOX');
  engine.db.tables.messages.set(message.id, { ...message, attachments: [meta] });
  return { engine, server };
};

describe('AttachmentContentService.stream', () => {
  it('streams a part in chunks', async () => {
    const { engine, server } = await setup('P'.repeat(1_000));
    const sink = collected();

    const streamed = await engine.services.attachments.stream(
      USER_ID,
      ATTACHMENT_ID,
      LIMIT,
      sink.sink,
    );

    expect(streamed).toEqual({
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      bytes: 1_000,
    });
    expect(sink.chunks.map((chunk) => chunk.byteLength)).toEqual([256, 256, 256, 232]);
    expect(sink.joined()).toBe('P'.repeat(1_000));
    expect(server.parts.reads.map((read) => read.section)).toEqual(['1']);
    expect(server.fetchedMessages).toEqual([]);
  });

  it('streams the source fallback in slices', async () => {
    const { engine, server } = await setup('S'.repeat(150_000));
    server.parts.arrange = () => [];
    const sink = collected();

    const streamed = await engine.services.attachments.stream(
      USER_ID,
      ATTACHMENT_ID,
      LIMIT,
      sink.sink,
    );

    expect(streamed).toEqual({
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      bytes: 150_000,
    });
    expect(sink.chunks.map((chunk) => chunk.byteLength)).toEqual([65_536, 65_536, 18_928]);
    expect(sink.joined()).toBe('S'.repeat(150_000));
    expect(server.fetchedMessages).toHaveLength(1);
  });

  it('streams an uploaded attachment from the store', async () => {
    const engine = createTestEngine();
    const uploaded = await engine.attachments.put(USER_ID, {
      filename: 'velky.bin',
      contentType: 'application/octet-stream',
      content: new TextEncoder().encode('U'.repeat(140_000)),
    });
    const sink = collected();

    const streamed = await engine.services.attachments.stream(
      USER_ID,
      uploaded.id,
      LIMIT,
      sink.sink,
    );

    expect(streamed).toEqual({
      filename: 'velky.bin',
      contentType: 'application/octet-stream',
      bytes: 140_000,
    });
    expect(sink.chunks.map((chunk) => chunk.byteLength)).toEqual([65_536, 65_536, 8_928]);
    expect(sink.joined()).toBe('U'.repeat(140_000));
  });

  it('rejects an unknown attachment with NotFoundError', async () => {
    const engine = createTestEngine({ receivedAttachments: true });
    const sink = collected();

    await expect(
      engine.services.attachments.stream(USER_ID, 'att_none' as AttachmentId, LIMIT, sink.sink),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(sink.chunks).toEqual([]);
  });
});
