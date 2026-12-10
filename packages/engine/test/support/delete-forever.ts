import type { ThreadSummary } from '@relay/shared/domain';
import { expect } from 'vitest';
import { deliverMail, ME, present, seedAccount, type SeededAccount } from './fixtures';
import type { FakeMailServer } from './mail/fake-mail-server';
import { type TestEngine, USER_ID } from './test-engine';

export interface TrashedThread extends SeededAccount {
  readonly thread: ThreadSummary;
}

export const onlyThread = (engine: TestEngine): ThreadSummary => {
  const threads = [...engine.db.tables.threads.values()];
  expect(threads).toHaveLength(1);
  return present(threads[0]);
};

export const trashedThread = async (
  engine: TestEngine,
  deliver: (server: FakeMailServer) => void = (server) => {
    deliverMail(server, 'Trash', { id: 'm1', date: '2026-11-14T08:00:00.000Z' });
  },
): Promise<TrashedThread> => {
  const seeded = await seedAccount(engine);
  seeded.server.addMailbox('Junk', 'spam');
  deliver(seeded.server);
  await engine.services.sync.syncAccount(USER_ID, seeded.account.id);
  return { ...seeded, thread: onlyThread(engine) };
};

export const sentReply = (server: FakeMailServer): void => {
  deliverMail(server, 'Sent', {
    id: 'r1',
    from: ME,
    inReplyTo: 'm1',
    references: ['m1'],
    date: '2026-11-14T09:00:00.000Z',
  });
};

export const uidsIn = (server: FakeMailServer, path: string): number[] => [
  ...server.mailbox(path).messages.keys(),
];

export const gate = () => {
  let release: () => void = () => undefined;
  let reached: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    reached = resolve;
  });
  const hold = async () => {
    reached();
    await opened;
  };
  return { hold, arrived, release };
};

export const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 20);
  });
