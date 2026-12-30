import assert from 'node:assert/strict';
import { firstRowText, nextRow, selectedRowText } from '../app/next-list';
import { waitForStart } from '../app/places';
import { eventually } from '../greenmail/eventually';
import { MAREK, OWNER } from '../slack/slack-people';
import { CHANNEL_ID } from '../slack/slack-seed';
import { deliverLive } from '../slack/slack-world';
import type { HubContext } from './hub-context';
import { LATEST_MENTION, OFFLINE_MENTION, RUNS, UNREAD_MAIL } from './hub-world';

const SETTLE_MS = 2_000;
const LOADED = [RUNS.waiting, RUNS.approval, RUNS.failed, UNREAD_MAIL] as const;

export const NEW_MENTIONS = 2;

export const selectFirst =
  (releaseSlack: () => void) =>
  async (context: HubContext): Promise<void> => {
    const { check, page, slack } = context;
    await check.attempt('Na rade selects the first row although Slack comes last', async () => {
      try {
        await waitForStart(page);
        for (const text of LOADED) {
          await nextRow(page, text).waitFor({ timeout: 30_000 });
        }
        await context.screenshot('restarted next before Slack');
        assert.equal(await nextRow(page, OFFLINE_MENTION).count(), 0);
      } finally {
        releaseSlack();
      }
      await nextRow(page, OFFLINE_MENTION).waitFor({ timeout: 30_000 });
      await page.waitForTimeout(SETTLE_MS);
      assert.ok((await firstRowText(page)).includes(OFFLINE_MENTION), 'the mention is first');
      assert.equal(await selectedRowText(page), await firstRowText(page));
      await context.screenshot('restarted next after Slack');
    });
    await check.attempt('the selection stays when something newer comes', async () => {
      const selected = await selectedRowText(page);
      deliverLive(slack.acme, {
        channel: CHANNEL_ID,
        user: MAREK,
        text: `<@${OWNER}> ${LATEST_MENTION}`,
      });
      const first = await eventually(
        () => firstRowText(page),
        (text) => text.includes(LATEST_MENTION),
      );
      assert.ok(first.includes(LATEST_MENTION), 'the newest mention is first');
      await page.waitForTimeout(SETTLE_MS);
      assert.equal(await selectedRowText(page), selected);
    });
  };
