import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { STUB_REPLIES } from '../ai/stub-ai-cli';
import { threadRow, waitForThreadRow } from '../app/inbox';
import { NEXT, SOURCES } from '../app/names';
import { nextTexts } from '../app/next-list';
import { openInbox, openSourcesPage, waitForStart } from '../app/places';
import { openedText } from '../app/returned-notice';
import { listedEntries, sidebarEntry } from '../app/sidebar';
import { showSource } from '../app/source-cards';
import { openFromNext } from './filing-steps';
import type { HubContext } from './hub-context';

const MAIL = 'Obed v piatok?';
const SUGGESTED_MS = 60_000;
const SETTLE_MS = 1_000;
const SUGGESTION_KEYS = ['1', '2', '3'] as const;

export const TYPED_REPLY = 'V piatok prídem o pol jednej, stôl prosím pre štyroch pri okne.';

const replyField = (page: Page): Locator => page.getByRole('textbox', { name: 'Odpoveď' });

const isFocused = (field: Locator): Promise<boolean> =>
  field.evaluate((element) => element === document.activeElement);

const typeOwnReply = async (page: Page): Promise<void> => {
  await page
    .locator('#thread .sug-l')
    .nth(SUGGESTION_KEYS.length - 1)
    .waitFor({
      timeout: SUGGESTED_MS,
    });
  await page.keyboard.press('1');
  await replyField(page).waitFor();
  assert.ok((await replyField(page).inputValue()).startsWith(STUB_REPLIES[0].body));
  await page.keyboard.press('Control+A');
  await page.keyboard.type(TYPED_REPLY);
};

export const keepTypedReply = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a suggestion key never replaces a typed reply', async () => {
    await openFromNext(context, MAIL);
    await typeOwnReply(page);
    await page.locator('#thread .t-h1').click();
    assert.equal(await isFocused(replyField(page)), false);
    for (const key of SUGGESTION_KEYS) {
      await page.keyboard.press(key);
      await page.waitForTimeout(SETTLE_MS);
      assert.equal(await replyField(page).inputValue(), TYPED_REPLY);
    }
    await context.screenshot('typed reply after the suggestion keys');
  });
};

export const hideMailOverReply = async (context: HubContext): Promise<void> => {
  const { check, guard, page } = context;
  await check.attempt('hiding mail over Na rade closes the mail with its reply', async () => {
    assert.equal(await replyField(page).inputValue(), TYPED_REPLY);
    await sidebarEntry(page, SOURCES.mail).click({ button: 'right' });
    assert.ok(await guard.chooseFromMenu('Skryť zdroj'));
    await page.locator('#thread').waitFor({ state: 'detached' });
    await waitForStart(page);
    await sidebarEntry(page, SOURCES.mail).waitFor({ state: 'detached' });
    assert.equal((await nextTexts(page)).includes(NEXT.sections.mail), false);
    await context.screenshot('mail hidden over a reply');
  });
  await check.attempt('the reply left by hiding mail is whole in the drafts', async () => {
    await openSourcesPage(page);
    await showSource(page, SOURCES.mail);
    assert.deepEqual(await listedEntries(page, [SOURCES.mail]), [SOURCES.mail]);
    await openInbox(page);
    await page.keyboard.press('g');
    await page.keyboard.press('d');
    await waitForThreadRow(page, MAIL);
    await threadRow(page, MAIL).click();
    assert.equal(await openedText(page), TYPED_REPLY);
    await context.screenshot('reply of hidden mail in the drafts');
  });
};
