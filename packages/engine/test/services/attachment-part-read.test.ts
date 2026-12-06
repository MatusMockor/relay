import type { AttachmentId } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { AttachmentAmbiguousError, AttachmentTooLargeError, NotFoundError } from '../../src';
import {
  logo,
  type Payload,
  pdf,
  readPart as read,
  repositioned,
  setupParts as setup,
} from '../support/attachment-part-setup';
import { HeaderAttachmentExtractor } from '../support/mail/header-attachment-extractor';
import { USER_ID } from '../support/test-engine';

const encoder = new TextEncoder();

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
    context.server.parts.arrange = () => [];
    const unlimited = (index: number) =>
      context.engine.services.attachments.content(
        USER_ID,
        context.ids[index] ?? ('att_none' as AttachmentId),
      );

    const first = await unlimited(0);
    const second = await unlimited(1);

    expect(first.content).toEqual(encoder.encode('FIRST'));
    expect(second.content).toEqual(encoder.encode('SECOND'));
    expect(context.server.parts.reads).toEqual([]);
    expect(context.server.fetchedMessages).toHaveLength(2);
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
