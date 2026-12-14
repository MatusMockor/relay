import { describe, expect, it } from 'vitest';
import { setupReply } from '../support/compose-setup';
import { deliverMail, seedAccount } from '../support/fixtures';
import { createTestEngine, USER_ID } from '../support/test-engine';

const gate = () => {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
};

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

  it('interrupts a sync that is still logging in', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const login = gate();
    server.beforeNextConnect = () => login.opened;
    const running = engine.services.sync.syncAccount(USER_ID, account.id);
    await new Promise((resolve) => setImmediate(resolve));

    expect(engine.services.sync.interruptConnections()).toBe(1);

    await expect(running).resolves.toMatchObject({ ok: false });
    expect(await engine.repositories.accounts.findById(USER_ID, account.id)).toMatchObject({
      status: 'connected',
    });
    login.open();
  });

  it('never connects a sync that was accepted before the interruption', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const connections = server.connections;
    let credentialReads = 0;
    engine.vault.beforeGet = () => {
      credentialReads += 1;
      return Promise.resolve();
    };
    engine.events.clear();
    const running = engine.services.sync.syncAccount(USER_ID, account.id);

    expect(engine.services.sync.interruptConnections()).toBe(0);

    await expect(running).resolves.toMatchObject({ ok: false });
    expect(server.connections).toBe(connections);
    expect(credentialReads).toBe(0);
    expect(engine.events.ofType('account.status')).toEqual([]);
    expect(await engine.repositories.accounts.findById(USER_ID, account.id)).toMatchObject({
      status: 'connected',
      lastError: null,
    });
  });

  it('never connects syncs or refreshes whose accounts were still being listed at the interruption', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const connections = server.connections;
    const syncing = engine.services.sync.syncUser(USER_ID);
    engine.services.sync.interruptConnections();
    await expect(syncing).resolves.toMatchObject([{ ok: false }]);

    const refreshing = engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });
    engine.services.sync.interruptConnections();
    await expect(refreshing).resolves.toMatchObject([{ ok: false }]);

    await expect(engine.services.sync.syncAccount(USER_ID, account.id)).resolves.toMatchObject({
      ok: true,
    });
    expect(server.connections).toBe(connections + 1);
  });

  it('keeps the account healthy when credentials fail to load during an interruption', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const connections = server.connections;
    engine.vault.beforeGet = () => {
      engine.vault.beforeGet = null;
      engine.services.sync.interruptConnections();
      return Promise.reject(new Error('Keychain timed out'));
    };

    await expect(engine.services.sync.syncAccount(USER_ID, account.id)).resolves.toMatchObject({
      ok: false,
    });

    expect(server.connections).toBe(connections);
    expect(await engine.repositories.accounts.findById(USER_ID, account.id)).toMatchObject({
      status: 'connected',
      lastError: null,
    });
  });

  it('never starts the sync queued behind an interrupted folder refresh', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const listing = gate();
    const stuck = gate();
    server.afterNextList = () => {
      listing.open();
      return stuck.opened;
    };
    const refresh = engine.services.sync.refreshFolders(USER_ID, { role: 'inbox' });
    await listing.opened;
    const scheduled = engine.services.sync.syncAccount(USER_ID, account.id);
    const connections = server.connections;

    expect(engine.services.sync.interruptConnections()).toBe(1);
    deliverMail(server, 'INBOX', { id: 'later', subject: 'Later' });
    const later = engine.services.sync.syncAccount(USER_ID, account.id);

    await expect(refresh).resolves.toMatchObject([{ ok: false }]);
    await expect(scheduled).resolves.toMatchObject({ ok: false });
    await expect(later).resolves.toMatchObject({ ok: true, newMessages: 1 });
    expect(server.connections).toBe(connections + 1);
    stuck.open();
  });

  it('fetches new inbox mail before it opens the other folders', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.services.sync.syncAccount(USER_ID, account.id);
    deliverMail(server, 'INBOX', { id: 'fresh', subject: 'Fresh' });
    deliverMail(server, 'Archive', { id: 'filed', subject: 'Filed' });
    server.statusCalls.length = 0;
    const openedBeforeInboxFetch: string[][] = [];
    server.beforeNextFetch = () => {
      openedBeforeInboxFetch.push([...server.statusCalls]);
    };

    await expect(engine.services.sync.syncAccount(USER_ID, account.id)).resolves.toMatchObject({
      ok: true,
      newMessages: 2,
    });

    expect(openedBeforeInboxFetch).toEqual([['INBOX']]);
    expect(server.statusCalls.length).toBeGreaterThan(1);
  });

  it('leaves the Sent copy of a sent message alone', async () => {
    const engine = createTestEngine();
    const { server, reply } = await setupReply(engine);
    const draft = await engine.services.compose.createDraft(USER_ID, reply);
    const appending = gate();
    const release = gate();
    server.beforeNextAppend = () => {
      appending.open();
      return release.opened;
    };
    const sending = engine.services.compose.send(USER_ID, { source: 'draft', draftId: draft.id });
    await appending.opened;

    expect(engine.services.sync.interruptConnections()).toBe(0);
    release.open();

    await expect(sending).resolves.toMatchObject({ status: 'sent' });
    expect(server.mailbox('Sent').messages.size).toBe(1);
  });
});
