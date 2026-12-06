import { describe, expect, it } from 'vitest';
import { NotFoundError, ProviderReadInterruptedError } from '../../src';
import { pdf, readPart, setupParts } from '../support/attachment-part-setup';
import { deliverMail } from '../support/fixtures';
import { historyDate } from '../support/history';
import { oldMailId, setupRemoteBodies, storedByHeader } from '../support/remote-bodies';
import { USER_ID } from '../support/test-engine';

const interruption = () => new ProviderReadInterruptedError('IMAP sent rows that do not answer');

const copyInSent = (index: number) =>
  setupRemoteBodies({}, ({ server }) => {
    deliverMail(server, 'Sent', {
      id: oldMailId(index),
      date: historyDate(index, 100),
      body: `Telo starej správy ${String(index)}`,
    });
  });

describe('a remote read interrupted by excess protocol traffic', () => {
  it('reports the body as a retryable failure without probing another copy', async () => {
    const { engine, seeded } = await copyInSent(5);
    const archived = storedByHeader(engine, oldMailId(5), 'Archive');
    seeded.server.failFetchUid = archived.uid;
    seeded.server.failFetchError = interruption();
    seeded.server.fetchedMessages.length = 0;

    await expect(engine.services.bodies.get(USER_ID, archived.id)).resolves.toEqual({
      status: 'offline',
    });

    expect(seeded.server.fetchedMessages).toEqual([{ path: 'Archive', uid: archived.uid }]);
  });

  it('rejects an attachment source read with the interruption, never as gone', async () => {
    const context = await setupParts([pdf('PART-BYTES')]);
    const message = storedByHeader(context.engine, 'parts', 'INBOX');
    context.server.parts.arrange = () => [];
    context.server.failFetchUid = message.uid;
    context.server.failFetchError = interruption();

    const refused = readPart(context, 0);

    await expect(refused).rejects.toBeInstanceOf(ProviderReadInterruptedError);
    await expect(refused).rejects.not.toBeInstanceOf(NotFoundError);
  });
});
