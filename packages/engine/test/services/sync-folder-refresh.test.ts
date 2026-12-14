import { describe, expect, it } from 'vitest';
import { deliverMail, present, seedAccount } from '../support/fixtures';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const gate = () => {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
};

const subjectsIn = async (engine: TestEngine, view: 'inbox' | 'archive') =>
  (await engine.services.inbox.list(USER_ID, { view, limit: 50 })).items.map(
    (thread) => thread.subject,
  );

const storedMessage = (engine: TestEngine, subject: string) =>
  [...engine.db.tables.messages.values()].find((message) => message.subject === subject);

describe('SyncService folder refresh', () => {
  it('resolves once the inbox is fetched and leaves other folders to a follow-up sync', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    const old = deliverMail(server, 'INBOX', { id: 'old', subject: 'Old' });
    await engine.services.sync.syncAccount(USER_ID, account.id);
    deliverMail(server, 'INBOX', { id: 'fresh', subject: 'Fresh' });
    deliverMail(server, 'Archive', { id: 'filed', subject: 'Filed' });
    server.updateFlags('INBOX', old, { seen: true, flagged: true });
    server.statusCalls.length = 0;
    engine.events.clear();
    const followUp = gate();
    server.afterNextList = () => {
      server.beforeNextConnect = () => followUp.opened;
      return Promise.resolve();
    };

    const [report] = await engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });

    expect(report).toMatchObject({ accountId: account.id, ok: true, deferred: false });
    expect(report?.newMessages).toBe(1);
    expect(new Set(server.statusCalls)).toEqual(new Set(['INBOX']));
    expect((await subjectsIn(engine, 'inbox')).sort()).toEqual(['Fresh', 'Old']);
    expect(await subjectsIn(engine, 'archive')).toEqual([]);
    expect(storedMessage(engine, 'Old')?.flags).toMatchObject({ seen: true, flagged: true });
    const inbox = await engine.repositories.mailboxes.findByRole(account.id, 'inbox');
    expect(engine.db.tables.syncStates.get(present(inbox).id)?.highestModseq).toBe(
      server.mailbox('INBOX').highestModseq.toString(),
    );

    followUp.open();
    await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(await subjectsIn(engine, 'archive')).toEqual(['Filed']);
    expect(
      engine.events
        .ofType('message.upserted')
        .filter((event) => event.data.message.subject === 'Fresh'),
    ).toHaveLength(1);
  });

  it('returns at once while a long sync of the account is still running', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'Hello' });
    const connect = gate();
    server.beforeNextConnect = () => connect.opened;
    const running = engine.services.sync.syncAccount(USER_ID, account.id);

    const reports = await engine.services.sync.refreshFolders(USER_ID, {
      accountIds: [account.id],
      role: 'inbox',
    });

    expect(reports).toEqual([
      {
        accountId: account.id,
        ok: true,
        error: null,
        deferred: true,
        newMessages: 0,
        updatedThreads: 0,
      },
    ]);
    connect.open();
    await expect(running).resolves.toMatchObject({ ok: true, newMessages: 1 });
    await engine.services.sync.syncAccount(USER_ID, account.id);
  });

  it('only refreshes the requested accounts', async () => {
    const engine = createTestEngine();
    const { account } = await seedAccount(engine);
    const other = await seedAccount(engine, { email: 'other@example.com', isPrimary: false });
    await engine.services.sync.syncAccount(USER_ID, account.id);
    await engine.services.sync.syncAccount(USER_ID, other.account.id);

    const reports = await engine.services.sync.refreshFolders(USER_ID, {
      accountIds: [other.account.id],
      role: 'inbox',
    });

    expect(reports.map((report) => report.accountId)).toEqual([other.account.id]);
  });

  it('defers when the folder changes its UIDVALIDITY between STATUS and FETCH', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'Hello' });
    server.beforeNextFetch = () => {
      server.mailbox('INBOX').uidValidity += 1;
    };

    const [report] = await engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });
    await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(report).toMatchObject({ ok: true, deferred: true });
  });

  it('defers when the folder changes its UIDVALIDITY after the fetch', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'Hello' });
    server.onFlagScan = (path) => {
      server.onFlagScan = null;
      server.mailbox(path).uidValidity += 1;
    };

    const [report] = await engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });
    await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(report).toMatchObject({ ok: true, deferred: true });
  });

  it('defers to the full sync while the initial sync of the folder is unfinished', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'Hello' });

    const [report] = await engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });
    await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(report).toMatchObject({ ok: true, deferred: true, newMessages: 0 });
    expect(await subjectsIn(engine, 'inbox')).toEqual(['Hello']);
  });
});
