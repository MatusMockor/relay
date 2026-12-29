import assert from 'node:assert/strict';
import { chatMessage, conversationPane, threadPane, isVisibleInList } from '../app/messenger';
import { openSearch, searchOption, searchPlace } from '../app/search';
import { openSidebarFolder } from '../app/sidebar';
import { takeInEverySize } from '../capture/small-window-shots';
import { ACME, ACME_ARCHIVE, ACME_CHANNEL, MEETINGS, TEXTS } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';
import { UNIFIED } from './unified-steps';

const STORED = 'Slack';
const FROM_SLACK = 'Ďalšie správy v Slacku';
const EVERYWHERE = 'Pošta aj Slack';
const SETTLED_MS = 500;
const MARKED = '.cm.marked';

export const searchMessages = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the search of all messages finds mail and Slack', async () => {
    await openSidebarFolder(page, UNIFIED);
    await openSearch(page, 'faktur');
    await searchOption(page, 'Maily').first().waitFor();
    await searchOption(page, STORED, TEXTS.root).waitFor();
    await takeInEverySize(context, 'search everywhere');
    await page.keyboard.press('Escape');
  });
  await check.attempt('a found reply opens in its thread and is marked', async () => {
    await openSearch(page, 'kontrola prázdneho');
    await page.locator('.spal-msg', { hasText: TEXTS.lastReply }).click();
    await threadPane(page).locator(MARKED, { hasText: TEXTS.lastReply }).waitFor();
    await takeInEverySize(context, 'search opened reply');
    await threadPane(page).locator(MARKED).waitFor({ state: 'detached' });
  });
  await check.attempt('a message older than the loaded history is found and opened', async () => {
    await openSidebarFolder(page, ACME_ARCHIVE);
    await conversationPane(page).locator('article.cm').first().waitFor();
    assert.equal(await chatMessage(conversationPane(page), TEXTS.archived).count(), 0);
    await openSearch(page, 'záloha databázy');
    await searchOption(page, FROM_SLACK, TEXTS.archived).waitFor();
    await takeInEverySize(context, 'search older message');
    await page.keyboard.press('Enter');
    await conversationPane(page).locator(MARKED, { hasText: TEXTS.archived }).waitFor();
    await page.waitForTimeout(SETTLED_MS);
    const found = chatMessage(conversationPane(page), TEXTS.archived);
    assert.equal(await isVisibleInList(found), true, 'the found message is in view');
    await context.screenshot('search opened older message');
    await page.getByRole('button', { name: 'Na najnovšie' }).click();
    await chatMessage(conversationPane(page), `Porada číslo ${String(MEETINGS)}.`).waitFor();
  });
  await check.attempt(
    'the search starts in the open conversation and widens by Enter',
    async () => {
      await openSidebarFolder(page, ACME_ARCHIVE);
      await openSearch(page, 'export faktúr');
      await searchPlace(page, `#${ACME_ARCHIVE}`).waitFor();
      await takeInEverySize(context, 'search in conversation');
      await page.locator('.spal-widen').waitFor();
      await page.keyboard.press('Enter');
      await searchPlace(page, ACME).waitFor();
      await searchOption(page, STORED, TEXTS.root).waitFor();
      await searchPlace(page, EVERYWHERE, false).click();
      await searchPlace(page, EVERYWHERE).waitFor();
      await page.locator('.spal-msg', { hasText: TEXTS.root }).click();
      await conversationPane(page).locator(MARKED, { hasText: TEXTS.root }).waitFor();
      await page.getByRole('heading', { name: new RegExp(ACME_CHANNEL) }).waitFor();
    },
  );
};
