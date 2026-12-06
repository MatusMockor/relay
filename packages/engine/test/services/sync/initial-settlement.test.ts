import { describe, expect, it } from 'vitest';
import { deliverMail, present, seedAccount } from '../../support/fixtures';
import { limitedEngine, syncAccount } from '../../support/source-limit';
import type { TestEngine } from '../../support/test-engine';

const ARCHIVE_FIRST_UID = 100;

const stateOf = (engine: TestEngine, path: string) => {
  const mailbox = present(
    [...engine.db.tables.mailboxes.values()].find((candidate) => candidate.path === path),
  );
  return present(engine.db.tables.syncStates.get(mailbox.id));
};

describe('initial sync settlement with a source limit', () => {
  it('completes a healthy mailbox when every message of another mailbox fails', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'inbox-1', subject: 'Prvá' });
    deliverMail(server, 'INBOX', { id: 'inbox-2', subject: 'Druhá' });
    server.mailbox('Archive').uidNext = ARCHIVE_FIRST_UID;
    deliverMail(server, 'Archive', { id: 'archive-1', subject: 'Archív prvý' });
    deliverMail(server, 'Archive', { id: 'archive-2', subject: 'Archív druhý' });
    server.limits.failUids.add(ARCHIVE_FIRST_UID);
    server.limits.failUids.add(ARCHIVE_FIRST_UID + 1);

    const report = await syncAccount(engine, account);

    expect(report.ok).toBe(false);
    expect(stateOf(engine, 'INBOX').initialWindow).toBeNull();
    expect(stateOf(engine, 'Archive').initialWindow).not.toBeNull();
  });
});
