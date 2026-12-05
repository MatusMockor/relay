import type { Message } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, present } from '../support/fixtures';
import { storedMessages } from '../support/history';
import {
  backfillAll,
  hasLocalBody,
  isRemote,
  newerThan,
  type OfflineSetup,
  setupOffline,
} from '../support/offline-window';
import { USER_ID } from '../support/test-engine';

const MB = 1024 * 1024;

const bySubject = (setup: OfflineSetup, id: string): Message =>
  present(storedMessages(setup.engine).find((message) => message.subject === `Subject ${id}`));

const withHugeAttachment = (maxBytes: number) =>
  setupOffline(
    '3m',
    {},
    {},
    (server) => {
      deliverMail(server, 'Archive', {
        id: 'huge',
        date: '2026-06-10T08:00:00.000Z',
        body: 'Telo veľkej správy',
        headers: { 'X-Test-Calendar': 'x'.repeat(25 * MB) },
      });
    },
    { remoteReadMaxBytes: maxBytes },
  );

describe('offline window hydration with a bounded body read', () => {
  it('hydrates through the bounded body read and never reads a full source', async () => {
    const setup = await withHugeAttachment(4_000_000);
    await backfillAll(setup);
    const { engine, seeded } = setup;
    const before = bySubject(setup, 'huge');
    expect(isRemote(before)).toBe(true);
    seeded.server.uidFetches.length = 0;
    seeded.server.fetchedBodyTexts.length = 0;

    setup.window.set('1y');
    await backfillAll(setup);

    const huge = bySubject(setup, 'huge');
    expect(seeded.server.uidFetches).toEqual([]);
    expect(seeded.server.fetchedMessages).toEqual([]);
    expect(seeded.server.fetchedBodyTexts).toContainEqual({
      path: 'Archive',
      uid: huge.uid,
      maxBytes: 4_000_000,
    });
    expect(hasLocalBody(huge)).toBe(true);
    expect(huge.textBody).toContain('Telo veľkej správy');
    expect(huge.attachments).toEqual(before.attachments);
    expect(huge.snippet).toBe(before.snippet);
    expect(newerThan(engine, '1y').every(hasLocalBody)).toBe(true);
    expect(await engine.services.bodies.get(USER_ID, huge.id)).toMatchObject({ status: 'local' });
  });

  it('skips a body over the limit, keeps it remote and does not ask again in the next slice', async () => {
    const setup = await withHugeAttachment(4);
    await backfillAll(setup);
    const { seeded } = setup;
    seeded.server.uidFetches.length = 0;
    seeded.server.fetchedBodyTexts.length = 0;

    setup.window.set('1y');
    await backfillAll(setup);
    const asked = seeded.server.fetchedBodyTexts.length;
    await backfillAll(setup);

    const huge = bySubject(setup, 'huge');
    expect(isRemote(huge)).toBe(true);
    expect(huge.textBody).toBeNull();
    expect(asked).toBeGreaterThan(0);
    expect(seeded.server.fetchedBodyTexts).toHaveLength(asked);
    expect(seeded.server.uidFetches).toEqual([]);
  });
});
