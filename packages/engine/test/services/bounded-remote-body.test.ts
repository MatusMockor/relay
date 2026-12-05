import { describe, expect, it } from 'vitest';
import { deliverMail, present } from '../support/fixtures';
import { historyDate } from '../support/history';
import { oldMailId, remoteOld, setupRemoteBodies } from '../support/remote-bodies';
import { USER_ID } from '../support/test-engine';

const OK_BODY = { status: 'ok', textBody: 'Telo starej správy 2', htmlBody: null };
const LIMIT = 2_000;

const withForeignOversized = () =>
  setupRemoteBodies({ remoteReadMaxBytes: LIMIT }, ({ server }) => {
    deliverMail(server, 'Sent', {
      id: oldMailId(2),
      date: historyDate(2, 100),
      body: 'Telo starej správy 2',
    });
    deliverMail(server, 'INBOX', { id: 'foreign', body: 'x'.repeat(LIMIT * 2) });
  });

describe('MessageBodyService with a bounded remote read', () => {
  it('parses the bounded source like a full read and caches it', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: LIMIT });
    const message = remoteOld(engine, 2);
    seeded.server.fetchedMessages.length = 0;

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual(OK_BODY);
    await engine.services.bodies.get(USER_ID, message.id);

    expect(seeded.server.fetchedBodyTexts).toEqual([
      { path: 'Archive', uid: message.uid, maxBytes: LIMIT },
    ]);
    expect(seeded.server.fetchedMessages).toEqual([]);
  });

  it('reports a body over the limit as too large and never caches it', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: 5 });
    const message = remoteOld(engine, 2);

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual({
      status: 'too_large',
    });
    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual({
      status: 'too_large',
    });

    expect(seeded.server.fetchedBodyTexts).toHaveLength(2);
    expect(seeded.server.fetchedMessages).toEqual([]);
    expect(engine.db.tables.messages.get(message.id)).toMatchObject({ bodyState: 'remote' });
  });

  it('keeps searching copies when an oversized answer belongs to another message', async () => {
    const { engine, seeded } = await withForeignOversized();
    const message = remoteOld(engine, 2);
    const archive = present(seeded.server.find('Archive'));
    const inbox = present(seeded.server.find('INBOX'));
    const foreign = [...inbox.messages.values()].find((record) =>
      new TextDecoder().decode(record.source).includes('<foreign@mail.test>'),
    );
    archive.messages.set(message.uid, { ...present(foreign), uid: message.uid });

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual(OK_BODY);
  });

  it('shows a partial body without caching it and refuses an incomplete one', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: LIMIT });
    const message = remoteOld(engine, 2);
    seeded.server.bodyTextFault = 'partial';

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual(OK_BODY);
    seeded.server.bodyTextFault = 'incomplete';

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual({
      status: 'gone',
    });
    expect(seeded.server.fetchedBodyTexts).toHaveLength(2);
  });

  it('treats a changed UIDVALIDITY as a missing copy, not as offline', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: LIMIT });
    const message = remoteOld(engine, 2);
    seeded.server.resetUidValidity('Archive');

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual({
      status: 'gone',
    });
    expect(seeded.server.fetchedBodyTexts).toHaveLength(1);
  });

  it('keeps the full source read without the option', async () => {
    const { engine, seeded } = await setupRemoteBodies();
    const message = remoteOld(engine, 2);
    seeded.server.fetchedMessages.length = 0;

    await engine.services.bodies.get(USER_ID, message.id);

    expect(seeded.server.fetchedMessages).toEqual([{ path: 'Archive', uid: message.uid }]);
    expect(seeded.server.fetchedBodyTexts).toEqual([]);
  });
});
