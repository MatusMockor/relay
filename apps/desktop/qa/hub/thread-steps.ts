import {
  conversationPane,
  openMessageThread,
  threadPane,
  waitForMarked,
  waitForMessage,
} from '../app/messenger';
import { NEXT } from '../app/names';
import { assertCount, assertOrder, nextRow, waitUntilGone } from '../app/next-list';
import { openConversation, openNext } from '../app/places';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import { deliverReply, deliverThreadMention } from '../slack/slack-world';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { DIRECT, THREAD_MENTION, THREAD_REPLY } from './hub-world';
import { AFTER_READING, openRow } from './next-steps';

const READ_MS = 1_500;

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
    await assertCount(page, AFTER_READING);
    await openNext(page);
    await waitUntilGone(page, THREAD_MENTION);
  });
};

export const readThreadReply = async (context: HubContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('a reply in an own thread is listed apart and not counted', async () => {
    await openNext(page);
    deliverReply(slack.acme, TEXTS.own, THREAD_REPLY);
    await assertOrder(page, [
      NEXT.sections.chat,
      DIRECT,
      NEXT.sections.attention,
      NEXT.sections.threads,
      THREAD_REPLY,
      NEXT.sections.finished,
      NEXT.sections.mail,
    ]);
    await assertCount(page, AFTER_READING);
    await takeEverywhere(context, 'next with a thread reply');
    await openRow(context, THREAD_REPLY);
    await waitForMarked(threadPane(page), THREAD_REPLY);
    await page.waitForTimeout(READ_MS);
    await openNext(page);
    await waitUntilGone(page, THREAD_REPLY);
  });
};
