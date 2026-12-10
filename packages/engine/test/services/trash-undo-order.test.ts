import type { ThreadAction } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, type MailSpec, present, seedAccount } from '../support/fixtures';
import type { FakeMailServer } from '../support/mail/fake-mail-server';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const DATE = '2026-11-14T08:00:00.000Z';
const FIRST: MailSpec = { id: 'a1', subject: 'Ponuka', date: DATE };
const replyTo = (id: string, subject: string): MailSpec => ({
  id,
  subject,
  inReplyTo: 'a1',
  references: ['a1'],
  date: '2026-11-14T09:00:00.000Z',
});

const decoder = new TextDecoder();

const subjectsIn = (server: FakeMailServer, path: string): string[] =>
  [...server.mailbox(path).messages.values()]
    .map(({ source }) => /^Subject: (.*)$/m.exec(decoder.decode(source))?.[1]?.trim() ?? '')
    .sort();

const archivedThread = async (engine: TestEngine) => {
  const { account, server } = await seedAccount(engine);
  deliverMail(server, 'Archive', FIRST);
  const sync = () => engine.services.sync.syncAccount(USER_ID, account.id);
  await sync();
  const thread = present([...engine.db.tables.threads.values()][0]);
  const act = (action: ThreadAction) => engine.services.actions.apply(USER_ID, thread.id, action);
  const archive = present(await engine.repositories.mailboxes.findByPath(account.id, 'Archive'));
  return { server, sync, act, archive };
};

describe('undoing a trash after the thread left Trash and came back', () => {
  it('keeps the original trash times through a move out of Trash and its undo', async () => {
    const engine = createTestEngine();
    const { server, sync, act, archive } = await archivedThread(engine);
    await act({ type: 'trash' });
    engine.clock.advance(60_000);
    deliverMail(server, 'INBOX', replyTo('b1', 'Re: Ponuka'));
    await sync();
    await act({ type: 'trash' });
    engine.clock.advance(60_000);
    await act({ type: 'move', mailboxId: archive.id });
    engine.clock.advance(60_000);
    await act({ type: 'undoMove' });
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka', 'Re: Ponuka']);

    await act({ type: 'undoTrash' });

    expect(subjectsIn(server, 'INBOX')).toEqual(['Re: Ponuka']);
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka']);
    await act({ type: 'restore' });
    expect(subjectsIn(server, 'Archive')).toEqual(['Ponuka']);
  });
});

describe('undoing a trash when the clock moved backward', () => {
  it('orders trashes by when they happened, not by the wall clock', async () => {
    const engine = createTestEngine();
    const { server, sync, act } = await archivedThread(engine);
    engine.clock.set('2026-11-14T10:00:30.000Z');
    await act({ type: 'trash' });
    engine.clock.set('2026-11-14T10:00:05.000Z');
    deliverMail(server, 'INBOX', replyTo('b1', 'Re: Ponuka'));
    deliverMail(server, 'INBOX', replyTo('c1', 'Re: Ponuka 2'));
    await sync();
    await act({ type: 'trash' });
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka', 'Re: Ponuka', 'Re: Ponuka 2']);

    const undone = await act({ type: 'undoTrash' });

    expect(undone.state).toBe('inbox');
    expect(subjectsIn(server, 'INBOX')).toEqual(['Re: Ponuka', 'Re: Ponuka 2']);
    expect(subjectsIn(server, 'Trash')).toEqual(['Ponuka']);
  });

  it('records trashes at clock time while the clock runs forward', async () => {
    const engine = createTestEngine();
    const { act } = await archivedThread(engine);
    engine.clock.set('2026-11-14T10:00:30.000Z');

    await act({ type: 'trash' });

    const times = [...engine.db.tables.pendingWork.values()]
      .filter((work) => work.kind === 'trash-origin')
      .map((work) => work.createdAt);
    expect(times).toEqual(['2026-11-14T10:00:30.000Z']);
  });
});
