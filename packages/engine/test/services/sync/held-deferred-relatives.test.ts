import { describe, expect, it } from 'vitest';
import { deliverMail, present, seedAccount } from '../../support/fixtures';
import type { FakeMailServer } from '../../support/mail/fake-mail-server';
import { isStored, limitedEngine, syncAccount } from '../../support/source-limit';
import type { TestEngine } from '../../support/test-engine';

const RELATIVES = ['r1', 'r2', 'r3', 'r4', 'r5'];
const LAST_RELATIVE_UID = RELATIVES.length;
const RELATIVE_FILL = 900_000;

const trashWindow = (engine: TestEngine) => {
  const trash = present(
    [...engine.db.tables.mailboxes.values()].find((mailbox) => mailbox.path === 'Trash'),
  );
  return engine.db.tables.syncStates.get(trash.id)?.initialWindow;
};

const failRetriedRelative = (server: FakeMailServer) => () => {
  const last = server.limits.selections.at(-1);
  const retried =
    last?.path === 'Archive' &&
    last.selection.kind === 'uids' &&
    last.selection.uids.length === 1 &&
    last.selection.uids[0] === LAST_RELATIVE_UID;
  if (retried) {
    server.limits.failUids.add(LAST_RELATIVE_UID);
  }
};

const seedThread = async () => {
  const engine = limitedEngine({ initialWindowDays: 30 });
  const { account, server } = await seedAccount(engine);
  RELATIVES.forEach((id) => {
    deliverMail(server, 'Archive', {
      id,
      subject: `Vlákno ${id}`,
      date: '2026-09-01T08:00:00.000Z',
      body: 'x'.repeat(RELATIVE_FILL),
    });
  });
  deliverMail(server, 'Trash', {
    id: 'held',
    subject: 'Re: Vlákno',
    date: '2026-11-14T08:00:00.000Z',
    references: RELATIVES,
  });
  return { engine, account, server };
};

describe('initial sync of a held mailbox whose relatives pass the source budget', () => {
  it('keeps the held mailbox incomplete until its deferred relatives are stored', async () => {
    const { engine, account, server } = await seedThread();
    server.limits.onSelection = failRetriedRelative(server);

    await syncAccount(engine, account);

    expect(isStored(engine, 'Vlákno r5')).toBe(false);
    expect(trashWindow(engine)).not.toBeNull();

    server.limits.onSelection = null;
    server.limits.failUids.clear();
    await syncAccount(engine, account);

    expect(isStored(engine, 'Vlákno r5')).toBe(true);
    expect(isStored(engine, 'Re: Vlákno')).toBe(true);
    expect(trashWindow(engine)).toBeNull();
  });

  it('keeps the held mailbox incomplete while a deferred relative later fails', async () => {
    const { engine, account, server } = await seedThread();
    server.limits.onSelection = failRetriedRelative(server);
    await syncAccount(engine, account);
    expect(trashWindow(engine)).not.toBeNull();

    server.limits.onSelection = null;
    await syncAccount(engine, account);

    expect(isStored(engine, 'Vlákno r5')).toBe(false);
    expect(isStored(engine, 'Re: Vlákno')).toBe(false);
    expect(trashWindow(engine)).not.toBeNull();

    server.limits.failUids.clear();
    await syncAccount(engine, account);

    expect(isStored(engine, 'Vlákno r5')).toBe(true);
    expect(isStored(engine, 'Re: Vlákno')).toBe(true);
    expect(trashWindow(engine)).toBeNull();
  });
});
