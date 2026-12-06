import { describeError, type MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import {
  newMailSession,
  type OutgoingMail,
  replySession,
  startActionRun,
} from '@relay/client/mobile';
import {
  afterDelivery,
  deliverMail,
  queryKeys,
  type RepliedThread,
  repliedThread,
} from '@relay/client/react';
import type { ThreadId, ThreadState, ThreadSummary } from '@relay/shared';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

const NOW = new Date(2026, 10, 30, 10, 15);
const LATER = new Date(2026, 11, 1, 8).toISOString();
const REPLY_TEXT = 'Pozriem sa na to zajtra';

const setup = async () => {
  const client = createDemoMailClient({ now: () => NOW });
  const queryClient = new QueryClient();
  const [thread] = (await client.listThreads({ view: 'inbox' })).items;
  expect(thread).toBeDefined();
  const { id } = thread as ThreadSummary;
  const reply = async (): Promise<OutgoingMail> => {
    const session = replySession(await client.getThread(id), await client.listAccounts());
    return {
      session: { ...session, content: { ...session.content, body: REPLY_TEXT } },
      thread: { threadId: id, origin: 'mail' },
    };
  };
  const stateOf = async (): Promise<ThreadState> => (await client.getThread(id)).thread.state;
  const cacheThread = async (): Promise<void> => {
    queryClient.setQueryData(queryKeys.thread(id), await client.getThread(id));
  };
  const remind = async (): Promise<void> => {
    await client.applyThreadAction(id, { type: 'remind', at: LATER });
  };
  const sendReply = async (via: MailClient, replied: RepliedThread) =>
    afterDelivery(via, queryClient, await deliverMail(via, await reply(), null), replied);
  return { client, queryClient, id, reply, stateOf, cacheThread, remind, sendReply };
};

const failing = (
  client: MailClient,
  change: Partial<Pick<MailClient, 'getThread' | 'applyThreadAction'>>,
): MailClient => ({ ...client, ...change });

const rejectRead = (): Promise<never> => Promise.reject(new Error('Vlákno sa nedá načítať'));

describe('deliverMail and afterDelivery', () => {
  it('reports sent with the Message-ID', async () => {
    const { client, id, reply } = await setup();
    const outcome = await deliverMail(client, await reply(), null);
    expect(outcome).toEqual({
      kind: 'sent',
      messageIdHeader: expect.stringMatching(/^<.+@.+>$/) as unknown,
      threadId: id,
    });
    const { messages } = await client.getThread(id);
    expect(messages.at(-1)?.textBody).toBe(REPLY_TEXT);
  });

  it('reports rejected when the sender account is gone', async () => {
    const { client } = await setup();
    const [account] = await client.listAccounts();
    expect(account).toBeDefined();
    const session = newMailSession(account as NonNullable<typeof account>);
    const mail: OutgoingMail = {
      session: {
        ...session,
        content: { ...session.content, to: [{ name: null, email: 'jana@example.sk' }] },
      },
      thread: null,
    };
    await client.removeAccount(session.content.accountId);
    const outcome = await deliverMail(client, mail, null);
    expect(outcome.kind).toBe('rejected');
    expect(outcome.kind === 'sent' ? null : describeError(outcome.error)).toBe(
      'Účet odosielateľa už neexistuje',
    );
  });

  it('archives a replied thread after a send', async () => {
    const { client, queryClient, id, stateOf, sendReply } = await setup();
    const replied = repliedThread(queryClient, client, id);
    expect(replied.actedAfter).toBe(false);
    expect(await sendReply(client, replied)).toBe('done');
    expect(await stateOf()).toBe('done');
    expect((await client.getThread(id)).thread.markedDone).not.toBe(true);
  });

  it('keeps a thread whose reminder changed during the window', async () => {
    const { client, queryClient, id, stateOf, remind, sendReply } = await setup();
    const replied = repliedThread(queryClient, client, id);
    await remind();
    expect(await sendReply(client, replied)).toBe('done');
    expect(await stateOf()).toBe('reminder');
  });

  it('keeps a thread that already had a reminder only when the rules say so', async () => {
    const unchanged = await setup();
    await unchanged.remind();
    await unchanged.cacheThread();
    const replied = repliedThread(unchanged.queryClient, unchanged.client, unchanged.id);
    expect(replied.remindAt).toBe(LATER);
    await unchanged.sendReply(unchanged.client, replied);
    expect(await unchanged.stateOf()).toBe('done');

    const acted = await setup();
    await acted.remind();
    await acted.cacheThread();
    const before = repliedThread(acted.queryClient, acted.client, acted.id);
    expect(startActionRun(acted.client, acted.id, 'remind', () => false)).not.toBeNull();
    await acted.remind();
    await acted.sendReply(acted.client, before);
    expect(await acted.stateOf()).toBe('reminder');
  });

  it('archives nothing after a rejected or uncertain outcome', async () => {
    const { client, queryClient, id, stateOf } = await setup();
    const replied = repliedThread(queryClient, client, id);
    const error = new Error('Server odmietol mail');
    expect(await afterDelivery(client, queryClient, { kind: 'rejected', error }, replied)).toBe(
      'done',
    );
    expect(await afterDelivery(client, queryClient, { kind: 'uncertain', error }, replied)).toBe(
      'done',
    );
    expect(await stateOf()).toBe('inbox');
  });

  it('keeps a thread in reminder when actedAfter is set', async () => {
    const readable = await setup();
    await readable.remind();
    await readable.cacheThread();
    const replied = repliedThread(readable.queryClient, readable.client, readable.id);
    await readable.sendReply(readable.client, { ...replied, actedAfter: true });
    expect(await readable.stateOf()).toBe('reminder');

    const unreadable = await setup();
    await unreadable.remind();
    await unreadable.cacheThread();
    const offline = failing(unreadable.client, { getThread: rejectRead });
    const snapshot = repliedThread(unreadable.queryClient, offline, unreadable.id);
    const outcome = await deliverMail(unreadable.client, await unreadable.reply(), null);
    await afterDelivery(offline, unreadable.queryClient, outcome, {
      ...snapshot,
      actedAfter: true,
    });
    expect(await unreadable.stateOf()).toBe('reminder');
  });

  it('reports a failed archive', async () => {
    const { client, queryClient, id, stateOf, sendReply } = await setup();
    const archiveFails = failing(client, {
      applyThreadAction: (threadId: ThreadId, action) =>
        action.type === 'archive'
          ? Promise.reject(new Error('Archivovanie zlyhalo'))
          : client.applyThreadAction(threadId, action),
    });
    const replied = repliedThread(queryClient, archiveFails, id);
    expect(await sendReply(archiveFails, replied)).toBe('failed');
    expect(await stateOf()).toBe('inbox');
  });
});
