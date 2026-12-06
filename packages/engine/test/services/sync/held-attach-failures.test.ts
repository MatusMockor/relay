import type { AccountId, MailboxRole } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, type MailSpec, present } from '../../support/fixtures';
import { seedGmailAccount } from '../../support/gmail-move-setup';
import { limitedEngine, retryEntries, syncAccount } from '../../support/source-limit';
import type { TestEngine } from '../../support/test-engine';

const LOST_UID = 100;

const KEPT: MailSpec = {
  id: 'k1',
  subject: 'Plán',
  labels: ['\\Inbox'],
  emailId: 'gm-k1',
  date: '2026-11-14T08:00:00.000Z',
};

const LOST: MailSpec = {
  id: 'lost',
  subject: 'Stratená',
  emailId: 'gm-lost',
  date: '2026-11-14T09:00:00.000Z',
};

const syncStateOf = async (engine: TestEngine, accountId: AccountId, role: MailboxRole) => {
  const mailbox = present(await engine.repositories.mailboxes.findByRole(accountId, role));
  return { mailbox, state: await engine.repositories.syncStates.find(mailbox.id) };
};

describe('initial Gmail sync of a held mailbox with a source limit', () => {
  it('counts an attached held copy as a success of its mailbox', async () => {
    const engine = limitedEngine({ initialWindowDays: 30 });
    const { account, server } = await seedGmailAccount(engine);
    deliverMail(server, 'INBOX', KEPT);
    deliverMail(server, 'Archive', KEPT);
    deliverMail(server, 'Trash', KEPT);
    server.mailbox('Trash').uidNext = LOST_UID;
    deliverMail(server, 'Trash', LOST);
    server.limits.failUids.add(LOST_UID);

    const report = await syncAccount(engine, account);

    const trash = await syncStateOf(engine, account.id, 'trash');
    expect(report.ok).toBe(true);
    expect(trash.state?.initialWindow).toBeNull();
    expect(retryEntries(engine)).toMatchObject([
      { kind: 'message', mailboxId: trash.mailbox.id, uid: LOST_UID },
    ]);
  });
});
