import { MessageIdSchema } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError, ProviderError, ValidationError } from '../../src';
import { gate, sentReply, settle, trashedThread, uidsIn } from '../support/delete-forever';
import { deliverMail, present, seedAccount } from '../support/fixtures';
import { createTestEngine, USER_ID } from '../support/test-engine';

const OLDER = '2026-11-14T08:00:00.000Z';
const NEWER = '2026-11-14T10:00:00.000Z';

describe('ThreadDeletionService on plain IMAP', () => {
  it('expunges a trashed thread on the server and removes it locally', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine);

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toEqual({ threadId: thread.id, deleted: 1, kept: 0, unknown: 0, thread: null });
    expect(uidsIn(server, 'Trash')).toEqual([]);
    expect(await engine.repositories.threads.findById(USER_ID, thread.id)).toBeNull();
    expect(engine.db.tables.messages.size).toBe(0);
    expect(engine.events.ofType('thread.removed')).toHaveLength(1);
  });

  it('refuses a thread that is not in Trash or Spam', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1' });
    await engine.services.sync.syncAccount(USER_ID, account.id);
    const thread = present([...engine.db.tables.threads.values()][0]);

    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(uidsIn(server, 'INBOX')).toHaveLength(1);
    expect(server.expunges.requests).toEqual([]);
  });

  it('keeps the Sent copy of a reply and the thread that holds it', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine, (mail) => {
      deliverMail(mail, 'Trash', { id: 'm1', date: OLDER });
      sentReply(mail);
    });

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toMatchObject({ deleted: 1, kept: 1, unknown: 0 });
    expect(result.thread?.id).toBe(thread.id);
    expect(uidsIn(server, 'Trash')).toEqual([]);
    expect(uidsIn(server, 'Sent')).toHaveLength(1);
    expect(await engine.repositories.messages.listByThread(USER_ID, thread.id)).toHaveLength(1);
  });

  it('expunges the Trash and the Spam part of a split thread', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine, (mail) => {
      deliverMail(mail, 'Trash', { id: 'm1', date: OLDER, emailId: 'objectid-1' });
      deliverMail(mail, 'Junk', { id: 'm2', inReplyTo: 'm1', references: ['m1'], date: NEWER });
    });

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toMatchObject({ deleted: 2, kept: 0, unknown: 0, thread: null });
    expect(uidsIn(server, 'Trash')).toEqual([]);
    expect(uidsIn(server, 'Junk')).toEqual([]);
    expect(server.expunges.requests.flatMap(({ request }) => request.targets)).toEqual([
      { uid: 1, messageId: '<m1@mail.test>', emailId: null },
      { uid: 1, messageId: '<m2@mail.test>', emailId: null },
    ]);
  });

  it('keeps the part whose UIDVALIDITY changed and still deletes the rest', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine, (mail) => {
      deliverMail(mail, 'Trash', { id: 'm1', date: OLDER });
      deliverMail(mail, 'Junk', { id: 'm2', inReplyTo: 'm1', references: ['m1'], date: NEWER });
    });
    server.resetUidValidity('Junk');

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toMatchObject({ deleted: 1, kept: 1, unknown: 0 });
    expect(uidsIn(server, 'Junk')).toHaveLength(1);
  });

  it('stops after an ambiguous failure and leaves later batches untouched', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine, (mail) => {
      deliverMail(mail, 'Trash', { id: 'm1', date: OLDER });
      deliverMail(mail, 'Junk', { id: 'm2', inReplyTo: 'm1', references: ['m1'], date: NEWER });
    });
    server.expunges.failExpungeIn = 'Trash';

    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toBeInstanceOf(
      ProviderError,
    );
    expect(server.expunges.requests.map(({ path }) => path)).toEqual(['Trash']);
    expect(uidsIn(server, 'Junk')).toHaveLength(1);
  });

  it('refuses while a provider operation for the thread is still pending', async () => {
    const engine = createTestEngine();
    const { account, server, thread } = await trashedThread(engine);
    const [message] = await engine.repositories.messages.listByThread(USER_ID, thread.id);
    await engine.repositories.pendingWork.put({
      accountId: account.id,
      kind: 'provider-op',
      ref: 'pending-move',
      payload: { messageId: present(message).id, change: { kind: 'move', role: 'inbox' } },
      createdAt: OLDER,
    });

    const deletion = engine.services.deletion.deleteForever(USER_ID, thread.id);

    await expect(deletion).rejects.toBeInstanceOf(ConflictError);
    await expect(deletion).rejects.toThrow(/ešte synchronizuje/);
    expect(uidsIn(server, 'Trash')).toHaveLength(1);
  });

  it('refuses while a provider operation keyed by a merged-away message id is pending', async () => {
    const engine = createTestEngine();
    const { account, server, thread } = await trashedThread(engine);
    const [message] = await engine.repositories.messages.listByThread(USER_ID, thread.id);
    const loser = MessageIdSchema.parse('merged-away-message');
    engine.db.tables.messageAliases.set(loser, present(message).id);
    await engine.repositories.pendingWork.put({
      accountId: account.id,
      kind: 'provider-op',
      ref: 'pending-flag',
      payload: { messageId: loser, change: { kind: 'move', role: 'inbox' } },
      createdAt: OLDER,
    });

    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toThrow(
      /ešte synchronizuje/,
    );
    expect(uidsIn(server, 'Trash')).toHaveLength(1);
    expect(server.expunges.requests).toEqual([]);
  });

  it('keeps a message whose mailbox has no synced UIDVALIDITY and reports it', async () => {
    const engine = createTestEngine();
    const { account, server, thread } = await trashedThread(engine, (mail) => {
      deliverMail(mail, 'Trash', { id: 'm1', date: OLDER });
      deliverMail(mail, 'Junk', { id: 'm2', inReplyTo: 'm1', references: ['m1'], date: NEWER });
    });
    const junk = present(await engine.repositories.mailboxes.findByPath(account.id, 'Junk'));
    await engine.repositories.syncStates.delete(junk.id);

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toMatchObject({ deleted: 1, kept: 1, unknown: 0 });
    expect(uidsIn(server, 'Trash')).toEqual([]);
    expect(uidsIn(server, 'Junk')).toHaveLength(1);
  });

  it('refuses when nothing can be verified and when UIDVALIDITY changed', async () => {
    const engine = createTestEngine();
    const { account, server, thread } = await trashedThread(engine);
    server.resetUidValidity('Trash');

    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(uidsIn(server, 'Trash')).toHaveLength(1);

    const trash = present(await engine.repositories.mailboxes.findByPath(account.id, 'Trash'));
    await engine.repositories.syncStates.delete(trash.id);
    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toThrow(
      /nepodarilo overiť/,
    );
    expect(server.expunges.requests).toHaveLength(1);
  });

  it('reports a failed batch as unknown and keeps what the server did not confirm', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine, (mail) => {
      deliverMail(mail, 'Trash', { id: 'm1', date: OLDER });
      deliverMail(mail, 'Junk', { id: 'm2', inReplyTo: 'm1', references: ['m1'], date: NEWER });
    });
    server.expunges.failExpungeIn = 'Junk';

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toMatchObject({ deleted: 1, kept: 0, unknown: 1 });
    expect(result.thread?.id).toBe(thread.id);
    expect(uidsIn(server, 'Junk')).toHaveLength(1);
    expect(await engine.repositories.messages.listByThread(USER_ID, thread.id)).toHaveLength(1);
  });

  it('fails with a Slovak error when the server cannot expunge safely or at all', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine);
    server.expunges.failExpungeIn = 'Trash';

    const failed = engine.services.deletion.deleteForever(USER_ID, thread.id);
    await expect(failed).rejects.toBeInstanceOf(ProviderError);
    await expect(failed).rejects.toThrow(/nepodarilo natrvalo vymazať/);

    const legacy = createTestEngine();
    const old = await seedAccount(legacy, {}, { uidplus: false });
    deliverMail(old.server, 'Trash', { id: 'm1' });
    await legacy.services.sync.syncAccount(USER_ID, old.account.id);
    const oldThread = present([...legacy.db.tables.threads.values()][0]);
    await expect(legacy.services.deletion.deleteForever(USER_ID, oldThread.id)).rejects.toThrow(
      /nepodporuje bezpečné trvalé vymazanie/,
    );
    expect(uidsIn(old.server, 'Trash')).toHaveLength(1);
  });
});

describe('ThreadDeletionService serialization', () => {
  it('runs a restore issued during verification only after the deletion', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedThread(engine);
    const held = gate();
    server.expunges.beforeExpunge = held.hold;

    const deletion = engine.services.deletion.deleteForever(USER_ID, thread.id);
    await held.arrived;
    const restore = engine.services.actions.apply(USER_ID, thread.id, { type: 'restore' });
    await settle();
    expect(uidsIn(server, 'INBOX')).toEqual([]);
    held.release();

    await expect(deletion).resolves.toMatchObject({ deleted: 1 });
    await expect(restore).rejects.toBeInstanceOf(NotFoundError);
    expect(uidsIn(server, 'INBOX')).toEqual([]);
    expect(uidsIn(server, 'Trash')).toEqual([]);
  });

  it('holds a sync of the account until the deletion has committed', async () => {
    const engine = createTestEngine();
    const { account, server, thread } = await trashedThread(engine);
    const held = gate();
    server.expunges.beforeExpunge = held.hold;
    const statusCalls = server.statusCalls.length;

    const deletion = engine.services.deletion.deleteForever(USER_ID, thread.id);
    await held.arrived;
    const sync = engine.services.sync.syncAccount(USER_ID, account.id);
    await settle();
    expect(server.statusCalls).toHaveLength(statusCalls);
    held.release();

    await expect(deletion).resolves.toMatchObject({ deleted: 1 });
    await sync;
    expect(engine.db.tables.messages.size).toBe(0);
  });
});
