import { replySession } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import type { IpcResult } from '@relay/shared/ipc';
import { expect, vi } from 'vitest';
import { hold } from './action-gates';
import { deliverMail } from './deliver-mail';
import { type Cleanups, type LocalSendWorld, startLocalSendWorld } from './local-send-world';

export interface TrashedLocalWorld extends LocalSendWorld {
  readonly thread: ThreadSummary;
}

const sendReply = async ({ client, threadId }: LocalSendWorld): Promise<void> => {
  const session = replySession(await client.getThread(threadId), await client.listAccounts());
  const outcome = await deliverMail(
    client,
    {
      session: { ...session, content: { ...session.content, body: 'Pošlem to zajtra.' } },
      thread: { threadId, origin: 'mail' },
    },
    null,
  );
  expect(outcome.kind).toBe('sent');
};

export const trashedLocalThread = async (
  cleanups: Cleanups,
  withSentReply: boolean,
): Promise<TrashedLocalWorld> => {
  const world = await startLocalSendWorld(cleanups);
  const { client, threadId, accountId } = world;
  if (withSentReply) {
    await sendReply(world);
  }
  await client.applyThreadAction(threadId, { type: 'trash' });
  await client.syncNow(accountId);
  const { items } = await client.listThreads({ view: 'trash' });
  const thread = items.find(({ id }) => id === threadId);
  expect(thread?.messageCount).toBe(withSentReply ? 2 : 1);
  return { ...world, thread: thread as ThreadSummary };
};

export interface HeldReply {
  readonly computed: () => Promise<readonly IpcResult<unknown>[]>;
  readonly release: () => void;
  readonly answered: () => Promise<unknown>;
}

export const holdFirstReply = ({ faults }: LocalSendWorld, channel: string): HeldReply => {
  const gate = hold();
  const replies: Promise<IpcResult<unknown>>[] = [];
  faults.set(channel, (_input, forward) => {
    if (replies.length > 0) {
      return null;
    }
    const reply = forward();
    replies.push(reply);
    return gate.released.then(() => reply);
  });
  return {
    computed: () =>
      vi.waitFor(() => {
        expect(replies).toHaveLength(1);
        return Promise.all(replies);
      }),
    release: gate.release,
    answered: async () => {
      await gate.released;
      return Promise.all(replies);
    },
  };
};
