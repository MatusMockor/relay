import type { Page } from 'playwright';
import { waitForThreadRow } from '../app/inbox';
import { nextRow, waitUntilGone } from '../app/next-list';
import { openInbox, openNext, waitForStart } from '../app/places';
import { closeThread } from '../app/thread-view';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { openRow } from './next-steps';

const LOOKED_AT = 'Nová verzia cenníka';
const DONE_BY_KEY = 'Týždenný report';
const TRASHED_BY_BUTTON = 'Prístup do VPN';

export const openFromNext = async (context: HubContext, subject: string): Promise<void> => {
  const { page } = context;
  await openNext(page);
  await nextRow(page, subject).waitFor();
  await openRow(context, subject);
  await page.locator('#thread .t-h1', { hasText: subject }).waitFor();
};

const goTo = async (page: Page, key: string): Promise<void> => {
  await openInbox(page);
  await page.keyboard.press('g');
  await page.keyboard.press(key);
};

export const fileFromNext = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('Escape returns from a mail to Na rade', async () => {
    await openFromNext(context, LOOKED_AT);
    await takeEverywhere(context, 'mail from next');
    await closeThread(page);
    await waitForStart(page);
  });
  await check.attempt('a mail from Na rade is done with a key', async () => {
    await openFromNext(context, DONE_BY_KEY);
    await page.keyboard.press('e');
    await waitForStart(page);
    await waitUntilGone(page, DONE_BY_KEY);
  });
  await check.attempt('a mail from Na rade is trashed with its button', async () => {
    await openFromNext(context, TRASHED_BY_BUTTON);
    await page
      .locator('.a-top .t-acts')
      .getByRole('button', { name: 'Do koša', exact: true })
      .click();
    await waitForStart(page);
    await waitUntilGone(page, TRASHED_BY_BUTTON);
  });
  await check.attempt('the filed mails are where they belong', async () => {
    await goTo(page, 'e');
    await waitForThreadRow(page, DONE_BY_KEY);
    await goTo(page, 'k');
    await waitForThreadRow(page, TRASHED_BY_BUTTON);
  });
};
