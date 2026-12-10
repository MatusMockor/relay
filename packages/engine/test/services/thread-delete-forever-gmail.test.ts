import { MessageIdSchema } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { ConflictError } from '../../src';
import { onlyThread, uidsIn } from '../support/delete-forever';
import { deliverMail, present } from '../support/fixtures';
import { seedGmailAccount } from '../support/gmail-move-setup';
import type { FakeMailServer } from '../support/mail/fake-mail-server';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const OLDER = '2026-11-14T08:00:00.000Z';
const NEWER = '2026-11-14T10:00:00.000Z';

const trashedGmailThread = async (
  engine: TestEngine,
  prepare: (server: FakeMailServer) => void,
) => {
  const seeded = await seedGmailAccount(engine);
  seeded.server.addMailbox('Spam', 'spam');
  deliverMail(seeded.server, 'Trash', { id: 'g1', emailId: '101', date: OLDER });
  prepare(seeded.server);
  await engine.services.sync.syncAccount(USER_ID, seeded.account.id);
  return { ...seeded, thread: onlyThread(engine) };
};

const searchedPaths = (server: FakeMailServer): string[] =>
  server.expunges.emailIdSearches.map((search) => search.path).sort();

describe('ThreadDeletionService on Gmail', () => {
  it('confirms permanence by X-GM-MSGID in All Mail, Trash and Spam', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedGmailThread(engine, () => undefined);

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toEqual({ threadId: thread.id, deleted: 1, kept: 0, unknown: 0, thread: null });
    expect(server.expunges.requests[0]?.request.targets).toEqual([
      { uid: 1, messageId: '<g1@mail.test>', emailId: '101' },
    ]);
    expect(searchedPaths(server)).toEqual(['Archive', 'Spam', 'Trash']);
    expect(server.gmailMessages.has('101')).toBe(false);
    expect(engine.db.tables.messages.size).toBe(0);
  });

  it('keeps a message that Gmail still holds after the expunge', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedGmailThread(engine, (mail) => {
      deliverMail(mail, 'Trash', {
        id: 'g2',
        emailId: '102',
        inReplyTo: 'g1',
        references: ['g1'],
        date: NEWER,
      });
      mail.expunges.survivors.add('102');
    });

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toMatchObject({ deleted: 1, kept: 1, unknown: 0 });
    expect(result.thread?.id).toBe(thread.id);
    expect(uidsIn(server, 'Trash')).toEqual([]);
    expect([...engine.db.tables.messages.values()].map((message) => message.emailId)).toEqual([
      '102',
    ]);
    expect(
      [...server.mailbox('Archive').messages.values()].map((record) => record.emailId),
    ).toEqual(['102']);
  });

  it('counts an unsynced alias as deleted once Gmail confirms its X-GM-MSGID is gone', async () => {
    const engine = createTestEngine();
    const { account, thread } = await trashedGmailThread(engine, () => undefined);
    const [message] = await engine.repositories.messages.listByThread(USER_ID, thread.id);
    const spam = present(await engine.repositories.mailboxes.findByPath(account.id, 'Spam'));
    const alias = MessageIdSchema.parse('gmail-alias');
    engine.db.tables.messages.set(alias, {
      ...present(message),
      id: alias,
      placements: [{ mailboxId: spam.id, uid: 9 }],
    });
    await engine.repositories.syncStates.delete(spam.id);

    const result = await engine.services.deletion.deleteForever(USER_ID, thread.id);

    expect(result).toEqual({ threadId: thread.id, deleted: 2, kept: 0, unknown: 0, thread: null });
    expect(engine.db.tables.messages.size).toBe(0);
  });

  it('reports an unknown outcome when a mailbox cannot be searched and keeps its placements', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedGmailThread(engine, (mail) => {
      mail.expunges.failEmailIdSearchIn = 'Archive';
    });

    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(uidsIn(server, 'Trash')).toEqual([]);
    expect(server.expunges.requests).toHaveLength(1);
    expect(engine.db.tables.messages.size).toBe(1);
  });

  it('cannot confirm permanence without an All Mail mailbox', async () => {
    const engine = createTestEngine();
    const { server, thread } = await trashedGmailThread(engine, (mail) => {
      mail.removeMailbox('Archive');
    });

    await expect(engine.services.deletion.deleteForever(USER_ID, thread.id)).rejects.toThrow(
      /nepodarilo overiť/,
    );
    expect(server.expunges.emailIdSearches).toEqual([]);
  });
});
