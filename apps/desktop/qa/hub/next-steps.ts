import assert from 'node:assert/strict';
import { conversationPane, openMessageThread, waitForMessage } from '../app/messenger';
import { NEXT, RIGHT_PANEL, SOURCES } from '../app/names';
import { assertCount, assertOrder, nextRow, nextTexts, waitUntilGone } from '../app/next-list';
import { nextList, openConversation, openNext } from '../app/places';
import { T3_WEB } from '../app/source-forms';
import { eventually } from '../greenmail/eventually';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { COUNTED, DIRECT, MENTION, READ_MAIL, RUNS, UNREAD_MAIL } from './hub-world';

const ORDER = [
  NEXT.sections.chat,
  MENTION,
  DIRECT,
  NEXT.sections.attention,
  RUNS.approval,
  RUNS.waiting,
  RUNS.failed,
  NEXT.sections.finished,
  RUNS.finishedElsewhere,
  RUNS.finished,
  NEXT.sections.mail,
  UNREAD_MAIL,
];

export const AFTER_READING = COUNTED.length - 1;

export const showWhatWaits = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await openNext(page);
  await check.attempt('Na rade lists what waits in the right order', async () => {
    await assertOrder(page, ORDER);
    await takeEverywhere(context, 'next');
  });
  await check.attempt('Na rade counts only messages and runs that wait or failed', async () => {
    await assertCount(page, COUNTED.length);
  });
  await check.attempt('running work and read mail stay out', async () => {
    const text = await nextTexts(page);
    assert.deepEqual(
      [RUNS.working, READ_MAIL].filter((item) => text.includes(item)),
      [],
    );
  });
  await check.attempt('the second tab keeps only what waits', async () => {
    await page.getByRole('main').getByRole('tab', { name: NEXT.toSolve }).click();
    await nextList(page).getByText(NEXT.sections.mail).waitFor({ state: 'detached' });
    await assertOrder(page, ORDER.slice(0, ORDER.indexOf(NEXT.sections.finished)));
    await context.screenshot('next to solve');
    await page.getByRole('main').getByRole('tab', { name: NEXT.everything }).click();
  });
};

const openRow = async ({ page }: HubContext, text: string): Promise<void> => {
  await nextRow(page, text).click();
  await page.keyboard.press('Enter');
};

const runsOpened = async ({ guard }: HubContext, expected: number): Promise<number> => {
  const count = async (): Promise<number> =>
    (await guard.opened()).filter((url) => url.startsWith(T3_WEB)).length;
  return eventually(count, (value) => value === expected);
};

export const openWhatFinished = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('an opened finished run leaves the list', async () => {
    await openRow(context, RUNS.finished);
    assert.equal(await runsOpened(context, 1), 1);
    await openNext(page);
    await waitUntilGone(page, RUNS.finished);
    await nextRow(page, RUNS.finishedElsewhere).waitFor();
    await assertCount(page, COUNTED.length);
  });
  await check.attempt('an opened failed run stays until it changes', async () => {
    await openRow(context, RUNS.failed);
    assert.equal(await runsOpened(context, 2), 2);
    await openNext(page);
    await nextRow(page, RUNS.failed).waitFor();
    await assertCount(page, COUNTED.length);
  });
};

export const readMention = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the mention has a preview with its actions', async () => {
    await nextRow(page, MENTION).click();
    const preview = page.getByRole('complementary', { name: RIGHT_PANEL });
    await preview.getByText(MENTION).first().waitFor();
    await preview.getByRole('button', { name: NEXT.openThread }).waitFor();
    await takeEverywhere(context, 'next mention preview');
  });
  await check.attempt('the mention opens its message and leaves once read', async () => {
    await openRow(context, MENTION);
    await waitForMessage(conversationPane(page), MENTION);
    await takeEverywhere(context, SOURCES.slack);
    await openNext(page);
    await waitUntilGone(page, MENTION);
    await nextRow(page, DIRECT).waitFor();
    await assertCount(page, AFTER_READING);
  });
};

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
