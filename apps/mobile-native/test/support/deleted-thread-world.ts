import { randomUUID } from 'node:crypto';
import type { ThreadSummary } from '@relay/shared';
import { waitFor } from '@testing-library/react-native';
import { appendToFolder } from '../../e2e/support/imap-append';
import type { NewJournaledSend } from '../../src/features/compose/journaled-send';
import { draftFor, seedEntry } from './recovery-driver';
import { type Cleanups, type SendWorld, startSendWorld, SYNC_TIMEOUT } from './send-world';

export const TRASHED = 'Otazka v kosi';
export const REPLY = `Re: ${TRASHED}`;

const ASKED_AT = new Date('2026-12-01T09:00:00Z');
const REPLIED_AT = new Date('2026-12-01T10:00:00Z');

const raw = (lines: readonly string[], sentAt: Date, body: string): string =>
  [...lines, `Date: ${sentAt.toUTCString()}`, 'MIME-Version: 1.0', '', body, ''].join('\r\n');

const trashedThread = async (world: SendWorld, messages: number) => {
  const { items } = await world.core.listThreads({ view: 'trash' });
  expect(items).toHaveLength(1);
  expect(items[0]?.messageCount).toBe(messages);
  return items[0];
};

export interface TrashedWorld {
  readonly world: SendWorld;
  readonly thread: ThreadSummary;
}

export const trashedReplyWorld = async (
  cleanups: Cleanups,
  sentReply: boolean,
): Promise<TrashedWorld> => {
  const world = await startSendWorld(cleanups);
  const question = `<otazka-${randomUUID()}@relay.test>`;
  const from = `From: ${world.recipient.email}`;
  const to = `To: ${world.sender.email}`;
  await appendToFolder(
    world.sender,
    'Trash',
    raw([from, to, `Subject: ${TRASHED}`, `Message-ID: ${question}`], ASKED_AT, 'Mate cas?'),
  );
  if (sentReply) {
    const headers = [`From: ${world.sender.email}`, `To: ${world.recipient.email}`];
    const reference = [`In-Reply-To: ${question}`, `References: ${question}`];
    const id = `Message-ID: <odpoved-${randomUUID()}@relay.test>`;
    await appendToFolder(
      world.sender,
      'Sent',
      raw([...headers, `Subject: ${REPLY}`, id, ...reference], REPLIED_AT, 'Mam.'),
    );
  }
  let thread: ThreadSummary | undefined;
  await waitFor(async () => {
    await world.core.syncNow(world.account.id);
    thread = await trashedThread(world, sentReply ? 2 : 1);
  }, SYNC_TIMEOUT);
  expect(thread).toBeDefined();
  return { world, thread: thread as ThreadSummary };
};

export const seedReply = async (
  { world, thread }: TrashedWorld,
  state: NewJournaledSend['state'],
  repliedSubject = TRASHED,
): Promise<NewJournaledSend> => {
  const { messages } = await world.core.getThread(thread.id);
  const question = messages.find(({ subject }) => subject === repliedSubject);
  expect(question).toBeDefined();
  return seedEntry(world, {
    state,
    draft: draftFor(world, {
      subject: REPLY,
      inReplyToThreadId: thread.id,
      inReplyToMessageId: question?.id ?? null,
    }),
    subject: REPLY,
    thread: { threadId: thread.id, origin: 'mail' },
    replied: { threadId: thread.id, remindAt: null, actedAfter: false },
  });
};
