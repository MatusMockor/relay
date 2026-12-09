// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { describeError } from '@relay/client';
import { type OutgoingMail, replySession, startActionRun } from '@relay/client/mobile';
import { afterDelivery, queryKeys, type RepliedThread, repliedThread } from '@relay/client/react';
import { type IpcResult, localInvokeChannels } from '@relay/shared/ipc';
import type { ThreadState } from '@relay/shared';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import { deliverMail } from '../support/deliver-mail';
import { type Cleanups, startLocalSendWorld } from '../support/local-send-world';

const REPLY_TEXT = 'Pozriem sa na to zajtra';

const chosen = () => ({ messageIdHeader: `<b1-${randomBytes(8).toString('hex')}@relay.test>` });

const refused = (message: string): Promise<IpcResult<unknown>> =>
  Promise.resolve({ ok: false, error: { code: 'provider_error', message } });

const isArchive = (input: unknown): boolean =>
  localInvokeChannels['local.threads.action'].input.safeParse(input).data?.action.type ===
  'archive';

describe('checkMailSender, dispatchMail and afterDelivery', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const setup = async () => {
    const world = await startLocalSendWorld(cleanups);
    const { client, threadId: id } = world;
    const queryClient = new QueryClient();
    const later = new Date(Date.now() + 2 * 86_400_000).toISOString();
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
      await client.applyThreadAction(id, { type: 'remind', at: later });
    };
    const sendReply = async (replied: RepliedThread) =>
      afterDelivery(
        client,
        queryClient,
        await deliverMail(client, await reply(), chosen()),
        replied,
      );
    return { ...world, id, queryClient, later, reply, stateOf, cacheThread, remind, sendReply };
  };

  it('reports sent with the Message-ID', async () => {
    const { client, accountId, id, reply } = await setup();
    const identity = chosen();

    const outcome = await deliverMail(client, await reply(), identity);

    expect(outcome).toEqual({
      kind: 'sent',
      messageIdHeader: identity.messageIdHeader,
      threadId: id,
    });
    expect(await client.lookupSentMail({ accountId, ...identity })).toEqual({ status: 'sent' });
    const { messages } = await client.getThread(id);
    expect(messages.at(-1)?.messageIdHeader).toBe(identity.messageIdHeader);
    expect(messages.at(-1)?.textBody?.trim()).toBe(REPLY_TEXT);
  });

  it('sends without a chosen Message-ID when none is given', async () => {
    const { client, id, reply } = await setup();

    const outcome = await deliverMail(client, await reply(), null);

    expect(outcome).toMatchObject({ kind: 'sent', threadId: id });
    const { messages } = await client.getThread(id);
    expect(outcome.kind === 'sent' ? outcome.messageIdHeader : null).toBe(
      messages.at(-1)?.messageIdHeader,
    );
    expect(messages.at(-1)?.messageIdHeader).toMatch(/^<.+@.+>$/);
  });

  it('reports rejected when the sender account is gone', async () => {
    const { client, accountId, reply } = await setup();
    const mail = await reply();
    await client.removeAccount(accountId);

    const outcome = await deliverMail(client, mail, chosen());

    expect(outcome.kind).toBe('rejected');
    expect(outcome.kind === 'sent' ? null : describeError(outcome.error)).toBe(
      'Účet odosielateľa už neexistuje',
    );
  });

  it('archives a replied thread after a send', async () => {
    const { client, queryClient, id, stateOf, sendReply } = await setup();
    const replied = repliedThread(queryClient, client, id);
    expect(replied.actedAfter).toBe(false);

    expect(await sendReply(replied)).toBe('done');

    expect(await stateOf()).toBe('done');
    expect((await client.getThread(id)).thread.markedDone).not.toBe(true);
  });

  it('keeps a thread whose reminder changed during the window', async () => {
    const { client, queryClient, id, stateOf, remind, sendReply } = await setup();
    const replied = repliedThread(queryClient, client, id);
    await remind();

    expect(await sendReply(replied)).toBe('done');

    expect(await stateOf()).toBe('reminder');
  });

  it('keeps a thread that already had a reminder only when the rules say so', async () => {
    const unchanged = await setup();
    await unchanged.remind();
    await unchanged.cacheThread();
    const replied = repliedThread(unchanged.queryClient, unchanged.client, unchanged.id);
    expect(replied.remindAt).toBe(unchanged.later);
    await unchanged.sendReply(replied);
    expect(await unchanged.stateOf()).toBe('done');

    const acted = await setup();
    await acted.remind();
    await acted.cacheThread();
    const before = repliedThread(acted.queryClient, acted.client, acted.id);
    expect(startActionRun(acted.client, acted.id, 'remind', () => false)).not.toBeNull();
    await acted.remind();
    await acted.sendReply(before);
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
    await readable.sendReply({ ...replied, actedAfter: true });
    expect(await readable.stateOf()).toBe('reminder');

    const unreadable = await setup();
    await unreadable.remind();
    await unreadable.cacheThread();
    const outcome = await deliverMail(unreadable.client, await unreadable.reply(), chosen());
    unreadable.faults.set('local.threads.get', () => refused('Vlákno sa nedá načítať'));
    const snapshot = repliedThread(unreadable.queryClient, unreadable.client, unreadable.id);
    await afterDelivery(unreadable.client, unreadable.queryClient, outcome, {
      ...snapshot,
      actedAfter: true,
    });
    unreadable.faults.clear();
    expect(await unreadable.stateOf()).toBe('reminder');
  });

  it('reports a failed archive', async () => {
    const { client, queryClient, id, stateOf, faults, sendReply } = await setup();
    faults.set('local.threads.action', (input) =>
      isArchive(input) ? refused('Archivovanie zlyhalo') : null,
    );
    const replied = repliedThread(queryClient, client, id);

    expect(await sendReply(replied)).toBe('failed');

    faults.clear();
    expect(await stateOf()).toBe('inbox');
  });
});
