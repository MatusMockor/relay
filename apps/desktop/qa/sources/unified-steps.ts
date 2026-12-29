import assert from 'node:assert/strict';
import { threadRow, waitForThreadRow } from '../app/inbox';
import { chatRow, conversationPane, waitForMessage } from '../app/messenger';
import { openSidebarFolder } from '../app/sidebar';
import { openThread } from '../app/thread-view';
import { takeThemed } from '../capture/themed-shots';
import { SMALL_INBOX_THREADS } from '../seed/small-inbox';
import { MAREK, PETRA } from '../slack/slack-people';
import {
  ACME_CHANNEL,
  BETA_CHANNEL,
  BETA_CHANNEL_ID,
  DIRECT_ID,
  DIRECT_PARTNER,
} from '../slack/slack-seed';
import { deliverLive } from '../slack/slack-world';
import type { SourcesContext } from './sources-context';

export const UNIFIED = 'Všetky správy';
const LATER = 'Ešte jedna otázka k návrhu.';
const DESIGN = 'Poslal som aj tmavú verziu ikon.';

export const checkUnifiedList = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  const newest = SMALL_INBOX_THREADS.at(-1)?.subject ?? '';
  await check.attempt('the unified list shows mail and Slack together', async () => {
    await openSidebarFolder(page, UNIFIED);
    await waitForThreadRow(page, newest);
    for (const name of [ACME_CHANNEL, DIRECT_PARTNER, BETA_CHANNEL]) {
      await chatRow(page, name).waitFor();
    }
    await takeThemed(context, 'unified list');
  });
  await check.attempt('live messages move conversations to the top as unread', async () => {
    deliverLive(slack.acme, { channel: DIRECT_ID, user: PETRA, text: LATER }, 'im');
    deliverLive(slack.beta, { channel: BETA_CHANNEL_ID, user: MAREK, text: DESIGN });
    await chatRow(page, DIRECT_PARTNER).filter({ hasText: LATER }).waitFor();
    await chatRow(page, BETA_CHANNEL).filter({ hasText: DESIGN }).waitFor();
    const leading = await page
      .locator('.a-row')
      .evaluateAll((rows) =>
        rows
          .slice(0, 2)
          .map(({ classList }) => ['chat-row', 'unread'].every((name) => classList.contains(name))),
      );
    assert.deepEqual(leading, [true, true], 'the first two rows are unread conversations');
    await takeThemed(context, 'unified list unread');
  });
  await check.attempt('a conversation opens from the list and gets read', async () => {
    await chatRow(page, DIRECT_PARTNER).click();
    await waitForMessage(conversationPane(page), LATER);
    await page
      .locator('button.src-f', { hasText: DIRECT_PARTNER })
      .locator('.n')
      .waitFor({ state: 'detached' });
    await takeThemed(context, 'unified conversation open');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await chatRow(page, DIRECT_PARTNER).waitFor();
    await chatRow(page, DIRECT_PARTNER).and(page.locator(':not(.unread)')).waitFor();
  });
  await check.attempt('a mail opens from the same list', async () => {
    await openThread(page, newest);
    await context.screenshot('unified mail open');
    await page.keyboard.press('Escape');
    await threadRow(page, newest).waitFor();
  });
};
