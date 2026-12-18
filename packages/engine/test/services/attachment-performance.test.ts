import type { AttachmentId } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { NotFoundError, ProviderError } from '../../src';
import { pdf, readPart, setupParts } from '../support/attachment-part-setup';
import { OTHER_USER_ID, USER_ID } from '../support/test-engine';

const decoder = new TextDecoder();

describe('attachment read performance', () => {
  it('reuses a lingering connection and parts listing across attachments of one message', async () => {
    const context = await setupParts([pdf('FIRST-PDF'), pdf('SECOND-PDF'), pdf('THIRD-PDF')]);
    const connectionsBefore = context.server.connections;

    const first = await context.engine.services.attachments.content(
      USER_ID,
      context.ids[0] ?? ('att_0' as AttachmentId),
    );
    const second = await context.engine.services.attachments.content(
      USER_ID,
      context.ids[1] ?? ('att_1' as AttachmentId),
    );
    const third = await context.engine.services.attachments.content(
      USER_ID,
      context.ids[2] ?? ('att_2' as AttachmentId),
    );

    expect(decoder.decode(first.content)).toBe('FIRST-PDF');
    expect(decoder.decode(second.content)).toBe('SECOND-PDF');
    expect(decoder.decode(third.content)).toBe('THIRD-PDF');
    expect(context.server.connections - connectionsBefore).toBe(1);
    expect(context.server.parts.listings).toHaveLength(1);
    expect(context.server.parts.reads.map((entry) => entry.section)).toEqual(['1', '2', '3']);
    expect(context.server.fetchedMessages).toEqual([]);
  });

  it('caches received attachment content until TTL expires and enforces ownership', async () => {
    const context = await setupParts([pdf('CACHED-BYTES')]);
    const id = context.ids[0] ?? ('att_0' as AttachmentId);

    const first = await context.engine.services.attachments.content(USER_ID, id);
    const second = await context.engine.services.attachments.content(USER_ID, id);

    expect(decoder.decode(first.content)).toBe('CACHED-BYTES');
    expect(decoder.decode(second.content)).toBe('CACHED-BYTES');
    expect(context.server.parts.reads).toHaveLength(1);

    await expect(
      context.engine.services.attachments.content(OTHER_USER_ID, id),
    ).rejects.toMatchObject({ code: 'not_found' });

    context.engine.clock.advance(16 * 60_000);
    await context.engine.services.attachments.content(USER_ID, id);
    expect(context.server.parts.reads).toHaveLength(2);
  });

  it('deduplicates concurrent reads for the same attachment', async () => {
    const context = await setupParts([pdf('SHARED-FLIGHT')]);
    const id = context.ids[0] ?? ('att_0' as AttachmentId);

    const [a, b, c] = await Promise.all([
      context.engine.services.attachments.content(USER_ID, id),
      context.engine.services.attachments.content(USER_ID, id),
      context.engine.services.attachments.content(USER_ID, id),
    ]);

    expect(decoder.decode(a.content)).toBe('SHARED-FLIGHT');
    expect(decoder.decode(b.content)).toBe('SHARED-FLIGHT');
    expect(decoder.decode(c.content)).toBe('SHARED-FLIGHT');
    expect(context.server.parts.reads).toHaveLength(1);
  });

  it('evicts the least recently used attachment when cacheBytes is exceeded', async () => {
    const context = await setupParts(
      [pdf('A'.repeat(12)), pdf('B'.repeat(12))],
      {},
      undefined,
      undefined,
      {
        cacheBytes: 16,
      },
    );
    const firstId = context.ids[0] ?? ('att_0' as AttachmentId);
    const secondId = context.ids[1] ?? ('att_1' as AttachmentId);

    await context.engine.services.attachments.content(USER_ID, firstId);
    await context.engine.services.attachments.content(USER_ID, secondId);
    await context.engine.services.attachments.content(USER_ID, secondId);
    await context.engine.services.attachments.content(USER_ID, firstId);

    expect(context.server.parts.reads.map((entry) => entry.section)).toEqual(['1', '2', '1']);
  });

  it('falls back to full source on unlimited reads when parts listing throws while reachable', async () => {
    const context = await setupParts([pdf('FALLBACK-BYTES')]);
    const id = context.ids[0] ?? ('att_0' as AttachmentId);
    context.server.parts.arrange = () => {
      throw new ProviderError('IMAP BODYSTRUCTURE was not returned');
    };

    const found = await context.engine.services.attachments.content(USER_ID, id);

    expect(decoder.decode(found.content)).toBe('FALLBACK-BYTES');
    expect(context.server.fetchedMessages).toHaveLength(1);
  });

  it('keeps skipping source fallback on capped reads when parts listing throws', async () => {
    const context = await setupParts([pdf('CAPPED-BYTES')]);
    context.server.parts.arrange = () => {
      throw new ProviderError('IMAP BODYSTRUCTURE was not returned');
    };

    await expect(readPart(context, 0)).rejects.toBeInstanceOf(NotFoundError);
    expect(context.server.fetchedMessages).toEqual([]);
  });
});
