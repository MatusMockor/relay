import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { conversationPane, waitForMessage } from '../app/messenger';
import { NEXT, RIGHT_PANEL } from '../app/names';
import { firstRowText, nextRow, nextTexts, selectedRowText, waitUntilGone } from '../app/next-list';
import { nextList, openNext, waitForStart } from '../app/places';
import { eventually } from '../greenmail/eventually';
import { MAREK, OWNER } from '../slack/slack-people';
import { CHANNEL_ID } from '../slack/slack-seed';
import { deliverLive } from '../slack/slack-world';
import type { HubContext } from './hub-context';
import { DIRECT, LATEST_MENTION, OFFLINE_MENTION, RUNS, UNREAD_MAIL } from './hub-world';
import { openRow } from './next-steps';

const SETTLE_MS = 2_000;
const LOADED = [RUNS.waiting, RUNS.approval, RUNS.failed, UNREAD_MAIL] as const;
const READ_MS = 1_500;
const MOST_MAILS = 12;
const STORED_SECTIONS = [NEXT.sections.chat, NEXT.sections.threads, NEXT.sections.mail];

export const NEW_MENTIONS = 2;

const previewOf = (page: Page): Locator => page.getByRole('complementary', { name: RIGHT_PANEL });

const assertOnDirect = async ({ page }: HubContext): Promise<void> => {
  assert.ok((await selectedRowText(page)).includes(DIRECT), 'the stored message is selected');
  await previewOf(page).getByText(DIRECT).first().waitFor();
};

const assertStillOnDirect = async (context: HubContext, first: string): Promise<void> => {
  const { page } = context;
  await page.waitForTimeout(SETTLE_MS);
  assert.ok((await firstRowText(page)).includes(first), `${first} is first`);
  await assertOnDirect(context);
  assert.equal(await previewOf(page).getByText(first).count(), 0);
};

export const keepSelection =
  (releaseSlack: () => void) =>
  async (context: HubContext): Promise<void> => {
    const { check, page, slack } = context;
    await check.attempt('the stored first row is selected before Slack answers', async () => {
      try {
        await waitForStart(page);
        for (const text of LOADED) {
          await nextRow(page, text).waitFor({ timeout: 30_000 });
        }
        assert.equal(await nextRow(page, OFFLINE_MENTION).count(), 0);
        assert.ok((await firstRowText(page)).includes(DIRECT), 'the stored message is first');
        await assertOnDirect(context);
        await context.screenshot('restarted next before Slack');
      } finally {
        releaseSlack();
      }
    });
    await check.attempt('a mention Slack brings later never moves the selection', async () => {
      await nextRow(page, OFFLINE_MENTION).waitFor({ timeout: 30_000 });
      await assertStillOnDirect(context, OFFLINE_MENTION);
      await context.screenshot('restarted next after Slack');
    });
    await check.attempt('a live mention never moves the selection', async () => {
      deliverLive(slack.acme, {
        channel: CHANNEL_ID,
        user: MAREK,
        text: `<@${OWNER}> ${LATEST_MENTION}`,
      });
      await nextRow(page, LATEST_MENTION).waitFor();
      await assertStillOnDirect(context, LATEST_MENTION);
    });
  };

const readMessage = async (page: Page, text: string): Promise<void> => {
  await waitForMessage(conversationPane(page), text);
  await page.waitForTimeout(READ_MS);
};

export const openSelected = async ({ check, page }: HubContext): Promise<void> => {
  await check.attempt('Enter opens the selected row, not the newer first one', async () => {
    await page.keyboard.press('Enter');
    await readMessage(page, DIRECT);
    await openNext(page);
    await waitUntilGone(page, DIRECT);
    await nextRow(page, LATEST_MENTION).waitFor();
    await nextRow(page, OFFLINE_MENTION).waitFor();
  });
};

const storedSections = async ({ page }: HubContext): Promise<string[]> => {
  const text = await nextTexts(page);
  return STORED_SECTIONS.filter((section) => text.includes(section));
};

const readMails = async (context: HubContext): Promise<void> => {
  const { page } = context;
  const rows = nextList(page).getByRole('option');
  for (let read = 0; read < MOST_MAILS; read += 1) {
    if (!(await nextTexts(page)).includes(NEXT.sections.mail)) {
      return;
    }
    const before = await rows.count();
    await rows.last().click();
    await page.keyboard.press('Enter');
    await page.locator('#thread .t-h1').waitFor();
    await page.waitForTimeout(READ_MS);
    await openNext(page);
    await eventually(
      () => rows.count(),
      (count) => count < before,
    );
  }
};

export const readEverythingStored = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('what was read leaves Na rade', async () => {
    await openNext(page);
    for (const text of [LATEST_MENTION, OFFLINE_MENTION]) {
      await openRow(context, text);
      await readMessage(page, text);
      await openNext(page);
      await waitUntilGone(page, text);
    }
    await readMails(context);
    assert.deepEqual(await storedSections(context), []);
  });
};

export const selectFirst =
  (releaseT3: () => void) =>
  async (context: HubContext): Promise<void> => {
    const { check, page } = context;
    await check.attempt('with nothing stored the first loaded row is selected', async () => {
      try {
        await waitForStart(page);
        await nextRow(page, RUNS.finishedElsewhere).waitFor({ timeout: 30_000 });
        await page.waitForTimeout(SETTLE_MS);
        assert.deepEqual(await storedSections(context), []);
        assert.ok((await firstRowText(page)).includes(RUNS.finishedElsewhere));
        await context.screenshot('empty start before T3 Code');
      } finally {
        releaseT3();
      }
      await nextRow(page, RUNS.waiting).waitFor({ timeout: 30_000 });
      await page.waitForTimeout(SETTLE_MS);
      assert.ok((await firstRowText(page)).includes(RUNS.waiting), 'what waits is first');
      assert.equal(await selectedRowText(page), await firstRowText(page));
      await context.screenshot('empty start after T3 Code');
    });
  };
