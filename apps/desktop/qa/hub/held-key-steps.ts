import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { holdKey } from '../app/held-key';
import { conversationPane, openMessageThread, threadPane, waitForMessage } from '../app/messenger';
import { assertCount, nextRow, waitUntilGone } from '../app/next-list';
import { openConversation, openNext } from '../app/places';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import { deliverThreadMention } from '../slack/slack-world';
import type { HubContext } from './hub-context';
import { HELD_MENTION, RUNS } from './hub-world';
import { AFTER_READING } from './next-steps';
import { assertNothingWritten } from './traffic';

export const HELD_DRAFT = 'Odkaz doplním, keď prejdú testy.';

const SETTLE_MS = 1_500;

const threadComposer = (page: Page): Locator =>
  threadPane(page).getByRole('textbox', { name: 'Odpovedať vo vlákne' });

const openOneRun = async ({ guard, page }: HubContext): Promise<void> => {
  await openNext(page);
  const before = (await guard.opened()).length;
  await nextRow(page, RUNS.failed).click();
  await holdKey(page, 'Enter');
  await page.waitForTimeout(SETTLE_MS);
  assert.equal((await guard.opened()).length, before + 1);
};

const leaveThreadDraft = async ({ page }: HubContext): Promise<void> => {
  await openConversation(page, ACME_CHANNEL);
  await waitForMessage(conversationPane(page), TEXTS.root);
  await openMessageThread(page, TEXTS.root);
  await threadComposer(page).click();
  await page.keyboard.type(HELD_DRAFT);
  await threadPane(page).getByRole('button', { name: 'Zavrieť vlákno' }).click();
  await threadPane(page).waitFor({ state: 'detached' });
};

const assertDraftKept = async (context: HubContext): Promise<void> => {
  const { page } = context;
  await threadComposer(page).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  assert.equal(await threadComposer(page).inputValue(), HELD_DRAFT);
  assertNothingWritten(context);
};

export const holdEnter = async (context: HubContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('a held Enter on Na rade opens one run', () => openOneRun(context));
  await check.attempt('a held Enter on Na rade never sends the stored Slack draft', async () => {
    await leaveThreadDraft(context);
    await openNext(page);
    deliverThreadMention(slack.acme, HELD_MENTION);
    await nextRow(page, HELD_MENTION).click();
    await holdKey(page, 'Enter');
    await assertDraftKept(context);
    await context.screenshot('stored draft after a held Enter');
    await assertCount(page, AFTER_READING);
  });
  await check.attempt('a held Enter on a message never sends the stored draft', async () => {
    await threadPane(page).getByRole('button', { name: 'Zavrieť vlákno' }).click();
    await threadPane(page).waitFor({ state: 'detached' });
    await conversationPane(page).locator('article.cm', { hasText: TEXTS.root }).first().focus();
    await holdKey(page, 'Enter');
    await assertDraftKept(context);
    await threadComposer(page).fill('');
    await openNext(page);
    await waitUntilGone(page, HELD_MENTION);
  });
};
