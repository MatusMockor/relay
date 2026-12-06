import type { AttachmentId, AttachmentMeta } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { AttachmentTooLargeError, type AttachmentChunkSink, attachmentReadLimit } from '../../src';
import { deliverMail, seedAccount } from '../support/fixtures';
import { attachmentHeader } from '../support/mail/header-attachment-extractor';
import type { FakeMailServer } from '../support/mail/fake-mail-server';
import { storedByHeader } from '../support/remote-bodies';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const ATTACHMENT_ID = 'att_fallback' as AttachmentId;
const LIMIT = attachmentReadLimit(1_000_000);
const CAP = 10_000;

interface Setup {
  readonly engine: TestEngine;
  readonly server: FakeMailServer;
  readonly chunks: Uint8Array[];
  readonly sink: AttachmentChunkSink;
}

const setup = async (
  content: string,
  storedSize: number,
  sourceFallbackMaxBytes: number | null,
): Promise<Setup> => {
  const engine = createTestEngine({
    receivedAttachments: true,
    attachmentReads: { sourceFallbackMaxBytes },
  });
  const { server, account } = await seedAccount(engine);
  deliverMail(server, 'INBOX', {
    id: 'fallback',
    headers: { 'X-Test-Attachment-1': attachmentHeader('stranka.html', 'text/html', content) },
  });
  await engine.services.sync.syncAccount(USER_ID, account.id);
  const message = storedByHeader(engine, 'fallback', 'INBOX');
  const meta: AttachmentMeta = {
    id: ATTACHMENT_ID,
    filename: 'stranka.html',
    contentType: 'text/html',
    size: storedSize,
    contentId: null,
    inline: false,
  };
  engine.db.tables.messages.set(message.id, { ...message, attachments: [meta] });
  server.parts.arrange = () => [];
  const chunks: Uint8Array[] = [];
  const sink: AttachmentChunkSink = (chunk) => {
    chunks.push(new Uint8Array(chunk));
    return Promise.resolve();
  };
  return { engine, server, chunks, sink };
};

describe('source fallback cap', () => {
  it('refuses an unmatched attachment over the cap without reading the source', async () => {
    const { engine, server, chunks, sink } = await setup('S'.repeat(100), 34_000, CAP);
    server.fetchedMessages.splice(0);

    const refused = engine.services.attachments.stream(USER_ID, ATTACHMENT_ID, LIMIT, sink);

    await expect(refused).rejects.toBeInstanceOf(AttachmentTooLargeError);
    await expect(refused).rejects.toMatchObject({ limitBytes: CAP, scope: 'content' });
    expect(server.fetchedMessages).toEqual([]);
    expect(chunks).toEqual([]);
  });

  it('opens an unmatched attachment under the cap', async () => {
    const { engine, server, chunks, sink } = await setup('S'.repeat(9_000), 9_000, CAP);
    server.fetchedMessages.splice(0);

    const streamed = await engine.services.attachments.stream(USER_ID, ATTACHMENT_ID, LIMIT, sink);

    expect(streamed).toEqual({ filename: 'stranka.html', contentType: 'text/html', bytes: 9_000 });
    expect(chunks.reduce((total, chunk) => total + chunk.byteLength, 0)).toBe(9_000);
    expect(server.fetchedMessages).toHaveLength(1);
  });

  it('opens a stored size three times the cap when it may be quoted-printable', async () => {
    const { engine, server, sink } = await setup('S'.repeat(9_000), 30_000, CAP);
    server.fetchedMessages.splice(0);

    const streamed = await engine.services.attachments.stream(USER_ID, ATTACHMENT_ID, LIMIT, sink);

    expect(streamed).toMatchObject({ bytes: 9_000 });
    expect(server.fetchedMessages).toHaveLength(1);
  });

  it('refuses decoded content over the cap when the stored size may still fit', async () => {
    const { engine, chunks, sink } = await setup('S'.repeat(12_000), 12_000, CAP);

    const refused = engine.services.attachments.stream(USER_ID, ATTACHMENT_ID, LIMIT, sink);

    await expect(refused).rejects.toMatchObject({ limitBytes: CAP, scope: 'content' });
    expect(chunks).toEqual([]);
  });

  it('refuses as too large when the provider stops an oversized source read', async () => {
    const { engine, server, chunks, sink } = await setup('S'.repeat(1_100_000), 9_000, CAP);
    server.refuseOversizedSources = true;
    server.fetchedMessages.splice(0);

    const refused = engine.services.attachments.stream(USER_ID, ATTACHMENT_ID, LIMIT, sink);

    await expect(refused).rejects.toBeInstanceOf(AttachmentTooLargeError);
    await expect(refused).rejects.toMatchObject({
      limitBytes: attachmentReadLimit(CAP).maxSourceBytes,
      scope: 'source',
    });
    expect(server.fetchedMessages).toHaveLength(1);
    expect(chunks).toEqual([]);
  });

  it('keeps the request limit when it is below the cap', async () => {
    const { engine, sink } = await setup('S'.repeat(600), 600, CAP);

    const refused = engine.services.attachments.stream(
      USER_ID,
      ATTACHMENT_ID,
      attachmentReadLimit(500),
      sink,
    );

    await expect(refused).rejects.toMatchObject({ limitBytes: 500 });
  });

  it('has no cap without the option, as on desktop', async () => {
    const { engine, server, sink } = await setup('S'.repeat(150_000), 150_000, null);
    server.fetchedMessages.splice(0);

    const streamed = await engine.services.attachments.stream(USER_ID, ATTACHMENT_ID, LIMIT, sink);

    expect(streamed).toEqual({
      filename: 'stranka.html',
      contentType: 'text/html',
      bytes: 150_000,
    });
    expect(server.fetchedMessages).toHaveLength(1);
  });
});
