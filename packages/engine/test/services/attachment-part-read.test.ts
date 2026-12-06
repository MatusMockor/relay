import type { AttachmentId, AttachmentMeta } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import {
  AttachmentAmbiguousError,
  AttachmentTooLargeError,
  attachmentReadLimit,
  NotFoundError,
  type RemoteAttachmentPart,
} from '../../src';
import { deliverMail, seedAccount } from '../support/fixtures';
import {
  attachmentHeader,
  HeaderAttachmentExtractor,
} from '../support/mail/header-attachment-extractor';
import { storedByHeader } from '../support/remote-bodies';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';
import type { FakeMailServer } from '../support/mail/fake-mail-server';

const LIMIT = attachmentReadLimit(1_000);
const encoder = new TextEncoder();

interface Payload {
  readonly filename: string;
  readonly contentType: string;
  readonly content: string;
  readonly contentId?: string;
}

interface Setup {
  readonly engine: TestEngine;
  readonly server: FakeMailServer;
  readonly ids: readonly AttachmentId[];
}

const metaOf = (payload: Payload, index: number): AttachmentMeta => ({
  id: `att_part_${String(index)}` as AttachmentId,
  filename: payload.filename,
  contentType: payload.contentType,
  size: 10,
  contentId: payload.contentId ?? null,
  inline: payload.contentId !== undefined,
});

const setup = async (
  payloads: readonly Payload[],
  stored: { readonly messageIdHeader?: string } = {},
  storedPayloads: readonly Payload[] = payloads,
  extractor: HeaderAttachmentExtractor = new HeaderAttachmentExtractor(),
): Promise<Setup> => {
  const engine = createTestEngine({ receivedAttachments: true, attachmentExtractor: extractor });
  const { server, account } = await seedAccount(engine);
  const headers = Object.fromEntries(
    payloads.map((payload, index) => [
      `X-Test-Attachment-${String(index + 1)}`,
      attachmentHeader(payload.filename, payload.contentType, payload.content, payload.contentId),
    ]),
  );
  deliverMail(server, 'INBOX', { id: 'parts', headers });
  await engine.services.sync.syncAccount(USER_ID, account.id);
  const message = storedByHeader(engine, 'parts', 'INBOX');
  const attachments = storedPayloads.map(metaOf);
  engine.db.tables.messages.set(message.id, { ...message, ...stored, attachments });
  return { engine, server, ids: attachments.map((attachment) => attachment.id) };
};

const pdf = (content: string): Payload => ({
  filename: 'a.pdf',
  contentType: 'application/pdf',
  content,
});

const logo = (content: string, contentId?: string): Payload => ({
  filename: 'logo.png',
  contentType: 'image/png',
  content,
  ...(contentId === undefined ? {} : { contentId }),
});

const read = ({ engine, ids }: Setup, index: number) =>
  engine.services.attachments.content(USER_ID, ids[index] ?? ('att_none' as AttachmentId), LIMIT);

const repositioned =
  (positions: readonly number[]) =>
  (parts: readonly RemoteAttachmentPart[]): RemoteAttachmentPart[] =>
    parts.map((part, index) => ({ ...part, position: positions[index] ?? part.position }));

describe('attachment reads by MIME section', () => {
  it('reads an attachment by section within the limit', async () => {
    const context = await setup([pdf('PART-BYTES')]);

    const found = await read(context, 0);

    expect(found.content).toEqual(encoder.encode('PART-BYTES'));
    expect(context.server.parts.reads.map((entry) => entry.section)).toEqual(['1']);
    expect(context.server.fetchedMessages).toEqual([]);
  });

  it('refuses a part whose decoded bytes pass the limit while streaming', async () => {
    const context = await setup([pdf('A'.repeat(5_000))]);

    const refusal = read(context, 0);

    await expect(refusal).rejects.toBeInstanceOf(AttachmentTooLargeError);
    await expect(refusal).rejects.toMatchObject({ scope: 'content', limitBytes: 1_000 });
    expect(context.server.parts.reads.map((entry) => entry.maxBytes)).toEqual([1_000]);
    expect(context.server.parts.delivered()).toBeLessThanOrEqual(1_001);
    expect(context.server.fetchedMessages).toEqual([]);
  });

  it('falls back to the bounded source read when no part matches', async () => {
    const context = await setup([pdf('SOURCE-BYTES')]);
    context.server.parts.arrange = () => [];

    const found = await read(context, 0);

    expect(found.content).toEqual(encoder.encode('SOURCE-BYTES'));
    expect(context.server.parts.reads).toEqual([]);
    expect(context.server.fetchedMessages).toHaveLength(1);
  });

  it('never returns another part with the same name and type', async () => {
    const context = await setup([pdf('FIRST'), pdf('SECOND')]);
    context.server.parts.arrange = repositioned([1, 0]);

    const first = await read(context, 0);
    const second = await read(context, 1);
    context.server.parts.arrange = repositioned([5, 6]);
    const unmatched = read(context, 0);

    expect(first.content).toEqual(encoder.encode('SECOND'));
    expect(second.content).toEqual(encoder.encode('FIRST'));
    await expect(unmatched).rejects.toBeInstanceOf(AttachmentAmbiguousError);
    await expect(unmatched).rejects.toMatchObject({ code: 'internal' });
    expect(context.server.fetchedMessages).toEqual([]);
  });

  it('picks the source fallback part by its stored content id', async () => {
    const context = await setup(
      [logo('FIRST', 'logo-a@mail.test'), logo('SECOND', 'logo-b@mail.test')],
      {},
      [logo('SECOND', '<logo-b@mail.test>')],
    );
    context.server.parts.arrange = () => [];

    const found = await read(context, 0);

    expect(found.content).toEqual(encoder.encode('SECOND'));
    expect(context.server.fetchedMessages).toHaveLength(1);
  });

  it('refuses a source fallback duplicate whose identity cannot be verified', async () => {
    const extractor = new HeaderAttachmentExtractor();
    const context = await setup([logo('FIRST'), logo('SECOND')], {}, [logo('SECOND')], extractor);
    context.server.parts.arrange = () => [];

    const refusal = read(context, 0);

    await expect(refusal).rejects.toBeInstanceOf(AttachmentAmbiguousError);
    expect(context.server.fetchedMessages).toHaveLength(1);
    expect(extractor.extracted).toEqual([]);
  });

  it('materializes only the matched attachment of the source fallback', async () => {
    const extractor = new HeaderAttachmentExtractor();
    const large = (name: string, fill: string): Payload => ({
      filename: name,
      contentType: 'application/pdf',
      content: fill.repeat(300),
    });
    const payloads = [large('a.pdf', 'A'), large('b.pdf', 'B'), large('c.pdf', 'C')];
    const context = await setup(payloads, {}, payloads, extractor);
    context.server.parts.arrange = () => [];

    const found = await read(context, 1);

    expect(found.content).toEqual(encoder.encode('B'.repeat(300)));
    expect(extractor.extracted).toEqual([{ index: 1, bytes: 300 }]);
  });

  it('never returns a source fallback part whose content id differs', async () => {
    const context = await setup(
      [logo('FIRST', 'logo-a@mail.test'), logo('OTHER', 'logo-c@mail.test')],
      {},
      [logo('SECOND', 'logo-b@mail.test')],
    );
    context.server.parts.arrange = () => [];

    const refusal = read(context, 0);

    await expect(refusal).rejects.toMatchObject({ code: 'not_found' });
  });

  it('reads aligned source duplicates by position without a limit', async () => {
    const context = await setup([logo('FIRST'), logo('SECOND')]);
    const unlimited = (index: number) =>
      context.engine.services.attachments.content(
        USER_ID,
        context.ids[index] ?? ('att_none' as AttachmentId),
      );

    const first = await unlimited(0);
    const second = await unlimited(1);

    expect(first.content).toEqual(encoder.encode('FIRST'));
    expect(second.content).toEqual(encoder.encode('SECOND'));
  });

  it('never reads an inline text part by section', async () => {
    const context = await setup([
      { filename: 'notes.txt', contentType: 'text/plain', content: 'TEXT-BYTES' },
    ]);
    context.server.parts.arrange = (parts) => parts.map((part) => ({ ...part, inlineText: true }));

    const found = await read(context, 0);

    expect(found.content).toEqual(encoder.encode('TEXT-BYTES'));
    expect(context.server.parts.reads).toEqual([]);
    expect(context.server.fetchedMessages).toHaveLength(1);
  });

  it('treats a location with another Message-ID as gone', async () => {
    const context = await setup([pdf('PART-BYTES')], { messageIdHeader: '<other@mail.test>' });

    const refusal = read(context, 0);

    await expect(refusal).rejects.toBeInstanceOf(NotFoundError);
    expect(context.server.parts.listings).toHaveLength(1);
    expect(context.server.parts.reads).toEqual([]);
    expect(context.server.fetchedMessages).toEqual([]);
  });
});
