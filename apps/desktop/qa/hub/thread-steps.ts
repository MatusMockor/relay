import {
  conversationPane,
  openMessageThread,
  threadPane,
  waitForMarked,
  waitForMessage,
} from '../app/messenger';
import { assertCount, nextRow, waitUntilGone } from '../app/next-list';
import { openConversation, openNext } from '../app/places';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import { deliverThreadMention } from '../slack/slack-world';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { THREAD_MENTION } from './hub-world';
import { AFTER_READING, openRow } from './next-steps';

export const readThread = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a thread opens beside its conversation', async () => {
    await openConversation(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.root);
    const thread = await openMessageThread(page, TEXTS.root);
    await waitForMessage(thread, TEXTS.lastReply);
    await takeEverywhere(context, 'slack thread');
    await thread.getByRole('button', { name: 'Zavrieť vlákno' }).click();
    await thread.waitFor({ state: 'detached' });
  });
};

export const readThreadMention = async (context: HubContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('a mention in a thread waits until its thread is read', async () => {
    await openNext(page);
    deliverThreadMention(slack.acme, THREAD_MENTION);
    await nextRow(page, THREAD_MENTION).waitFor();
    await assertCount(page, AFTER_READING + 1);
    await context.screenshot('next with a thread mention');
    await openRow(context, THREAD_MENTION);
    await waitForMarked(threadPane(page), THREAD_MENTION);
    await openNext(page);
    await waitUntilGone(page, THREAD_MENTION);
    await assertCount(page, AFTER_READING);
  });
};
