import type { ThreadAction } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, type MailSpec, present, seedAccount } from '../support/fixtures';
import { GMAIL_FIRST, inboxAndAllMail, seedGmailAccount } from '../support/gmail-move-setup';
import type { FakeMailServer } from '../support/mail/fake-mail-server';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const DATE = '2026-11-14T08:00:00.000Z';
const FIRST: MailSpec = { id: 'a1', subject: 'Ponuka', date: DATE };
const REPLY: MailSpec = {
  id: 'b1',
  subject: 'Re: Ponuka',
  inReplyTo: 'a1',
  references: ['a1'],
  date: '2026-11-14T09:00:00.000Z',
};

const decoder = new TextDecoder();

const subjectsIn = (server: FakeMailServer, path: string): string[] =>
  [...server.mailbox(path).messages.values()]
    .map(({ source }) => /^Subject: (.*)$/m.exec(decoder.decode(source))?.[1]?.trim() ?? '')
    .sort();

const syncedThread = async (engine: TestEngine, deliveries: readonly [string, MailSpec][]) => {
  const { account, server } = await seedAccount(engine);
  deliveries.forEach(([path, spec]) => deliverMail(server, path, spec));
  const sync = () => engine.services.sync.syncAccount(USER_ID, account.id);
  await sync();
  const thread = present([...engine.db.tables.threads.values()][0]);
  const act = (action: ThreadAction) => engine.services.actions.apply(USER_ID, thread.id, action);
  return { server, sync, act };
};

const replyAfterEarlierTrash = async (engine: TestEngine) => {
  const setup = await syncedThread(engine, [['Archive', FIRST]]);
  await setup.act({ type: 'trash' });
  engine.clock.advance(60_000);
  deliverMail(setup.server, 'INBOX', REPLY);
  await setup.sync();
  await setup.act({ type: 'trash' });
  return setup;
};

describe('undoing a trash', () => {
  it('returns only the messages the trash moved and leaves earlier trashed mail in Trash', async () => {
    const engine = createTestEngine();
    const { server, act } = await replyAfterEarlierTrash(engine);
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka', 'Re: Ponuka']);

    const undone = await act({ type: 'undoTrash' });

    expect(undone.state).toBe('inbox');
    expect(subjectsIn(server, 'INBOX')).toEqual(['Re: Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka']);
    expect(subjectsIn(server, 'Archive')).toEqual([]);
  });

  it('keeps the origin of earlier trashed mail for a later restore', async () => {
    const engine = createTestEngine();
    const { server, act } = await replyAfterEarlierTrash(engine);
    await act({ type: 'undoTrash' });

    await act({ type: 'restore' });

    expect(subjectsIn(server, 'Archive')).toEqual(['Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual([]);
  });

  it('returns every message moved by one trash of the thread', async () => {
    const engine = createTestEngine();
    const { server, act } = await syncedThread(engine, [
      ['Archive', FIRST],
      ['INBOX', REPLY],
    ]);
    await act({ type: 'trash' });

    const undone = await act({ type: 'undoTrash' });

    expect(undone.state).toBe('inbox');
    expect(subjectsIn(server, 'Archive')).toEqual(['Ponuka']);
    expect(subjectsIn(server, 'INBOX')).toEqual(['Re: Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual([]);
  });

  it('restores mail trashed outside Relay to the inbox when nothing recorded the trash', async () => {
    const engine = createTestEngine();
    const { server, act } = await syncedThread(engine, [['Trash', FIRST]]);

    const undone = await act({ type: 'undoTrash' });

    expect(undone.state).toBe('inbox');
    expect(subjectsIn(server, 'INBOX')).toEqual(['Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual([]);
  });
});

describe('undoing a trash on Gmail', () => {
  it('returns only the reply the trash moved and leaves the earlier trashed message in Trash', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedGmailAccount(engine);
    const sync = () => engine.services.sync.syncAccount(USER_ID, account.id);
    inboxAndAllMail(server, { ...GMAIL_FIRST, subject: 'Ponuka' });
    await sync();
    const thread = present([...engine.db.tables.threads.values()][0]);
    const act = (action: ThreadAction) => engine.services.actions.apply(USER_ID, thread.id, action);
    await act({ type: 'trash' });
    await sync();
    engine.clock.advance(60_000);
    inboxAndAllMail(server, {
      ...REPLY,
      inReplyTo: 'g1',
      references: ['g1'],
      labels: ['\\Inbox'],
      emailId: 'gm-2',
    });
    await sync();
    await act({ type: 'trash' });
    await sync();

    const undone = await act({ type: 'undoTrash' });
    await sync();

    expect(undone.state).toBe('inbox');
    expect(subjectsIn(server, 'INBOX')).toEqual(['Re: Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka']);
  });
});

describe('restoring a thread from Trash', () => {
  it('returns every trashed message of the thread, including mail trashed earlier', async () => {
    const engine = createTestEngine();
    const { server, act } = await replyAfterEarlierTrash(engine);

    const restored = await act({ type: 'restore' });

    expect(restored.state).toBe('inbox');
    expect(subjectsIn(server, 'Archive')).toEqual(['Ponuka']);
    expect(subjectsIn(server, 'INBOX')).toEqual(['Re: Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual([]);
  });
});
