import { describe, expect, it } from 'vitest';
import { present } from '../support/fixtures';
import { remoteOld, setupRemoteBodies } from '../support/remote-bodies';
import { USER_ID } from '../support/test-engine';

const BODY = 'Telo starej správy 2';
const BODY_BYTES = new TextEncoder().encode(BODY).byteLength;

describe('MessageBodyService with a bounded remote read', () => {
  it('reads only the body text within the limit and caches it', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: BODY_BYTES });
    const message = remoteOld(engine, 2);
    seeded.server.fetchedMessages.length = 0;

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual({
      status: 'ok',
      textBody: BODY,
      htmlBody: null,
    });
    await engine.services.bodies.get(USER_ID, message.id);

    expect(seeded.server.fetchedBodyTexts).toEqual([
      { path: 'Archive', uid: message.uid, maxBytes: BODY_BYTES },
    ]);
    expect(seeded.server.fetchedMessages).toEqual([]);
  });

  it('reports a body over the limit as too large and never caches it', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: BODY_BYTES - 1 });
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

  it('refuses a bounded body whose Message-ID belongs to another message', async () => {
    const { engine, seeded } = await setupRemoteBodies({ remoteReadMaxBytes: 1_000 });
    const message = remoteOld(engine, 2);
    const archive = present(seeded.server.find('Archive'));
    const other = present(archive.messages.get(message.uid + 1));
    archive.messages.set(message.uid, { ...other, uid: message.uid });

    await expect(engine.services.bodies.get(USER_ID, message.id)).resolves.toEqual({
      status: 'gone',
    });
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
