import { randomUUID } from 'node:crypto';
import type { ThreadSummary } from '@relay/shared';
import { waitFor } from '@testing-library/react-native';
import { appendToFolder } from '../../e2e/support/imap-append';
import type { NewJournaledSend } from '../../src/features/compose/journaled-send';
import { draftFor, seedEntry } from './recovery-driver';
import { threadIn } from './send-driver';
import { type Cleanups, type SendWorld, startSendWorld, SYNC_TIMEOUT } from './send-world';

export const TRASHED = 'Otazka v kosi';
export const REPLY = `Re: ${TRASHED}`;

const raw = (lines: readonly string[], body: string): string =>
  [...lines, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', '', body, ''].join('\r\n');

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
    raw([from, to, `Subject: ${TRASHED}`, `Message-ID: ${question}`], 'Mate cas?'),
  );
  if (sentReply) {
    const headers = [`From: ${world.sender.email}`, `To: ${world.recipient.email}`];
    const reference = [`In-Reply-To: ${question}`, `References: ${question}`];
    const id = `Message-ID: <odpoved-${randomUUID()}@relay.test>`;
    await appendToFolder(
      world.sender,
      'Sent',
      raw([...headers, `Subject: ${REPLY}`, id, ...reference], 'Mam.'),
    );
  }
  let thread: ThreadSummary | undefined;
  await waitFor(async () => {
    await world.core.syncNow(world.account.id);
    thread = await threadIn(world.core, 'trash', sentReply ? REPLY : TRASHED);
    expect(thread).toBeDefined();
  }, SYNC_TIMEOUT);
  expect(thread).toBeDefined();
  return { world, thread: thread as ThreadSummary };
};

export const seedReply = async (
  { world, thread }: TrashedWorld,
  state: NewJournaledSend['state'],
): Promise<NewJournaledSend> => {
  const [question] = (await world.core.getThread(thread.id)).messages;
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
