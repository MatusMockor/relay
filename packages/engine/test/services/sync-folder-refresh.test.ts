import { describe, expect, it } from 'vitest';
import { deliverMail, seedAccount } from '../support/fixtures';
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

describe('SyncService folder refresh', () => {
  it('resolves once the inbox is fetched and leaves other folders to a follow-up sync', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'old', subject: 'Old' });
    await engine.services.sync.syncAccount(USER_ID, account.id);
    deliverMail(server, 'INBOX', { id: 'fresh', subject: 'Fresh' });
    deliverMail(server, 'Archive', { id: 'filed', subject: 'Filed' });
    server.statusCalls.length = 0;
    const followUp = gate();
    server.afterNextList = () => {
      server.beforeNextConnect = () => followUp.opened;
      return Promise.resolve();
    };

    const [report] = await engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });

    expect(report).toMatchObject({ accountId: account.id, ok: true, deferred: false });
    expect(report?.newMessages).toBe(1);
    expect(server.statusCalls).toEqual(['INBOX']);
    expect((await subjectsIn(engine, 'inbox')).sort()).toEqual(['Fresh', 'Old']);
    expect(await subjectsIn(engine, 'archive')).toEqual([]);

    followUp.open();
    await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(await subjectsIn(engine, 'archive')).toEqual(['Filed']);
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

describe('SyncService connection interruption', () => {
  it('fails a sync stuck on a dead connection fast without marking the account broken', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const listing = gate();
    const stuck = gate();
    server.afterNextList = () => {
      listing.open();
      return stuck.opened;
    };
    const running = engine.services.sync.syncAccount(USER_ID, account.id);
    await listing.opened;

    expect(engine.services.sync.interruptConnections()).toBe(1);

    await expect(running).resolves.toMatchObject({ ok: false });
    expect(await engine.repositories.accounts.findById(USER_ID, account.id)).toMatchObject({
      status: 'connected',
      lastError: null,
    });
    deliverMail(server, 'INBOX', { id: 'after', subject: 'After' });
    await expect(engine.services.sync.syncAccount(USER_ID, account.id)).resolves.toMatchObject({
      ok: true,
      newMessages: 1,
    });
    stuck.open();
  });
});
