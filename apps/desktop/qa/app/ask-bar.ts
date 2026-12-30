import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';

export const askBar = (page: Page): Locator =>
  page.getByRole('group', { name: 'Označený text správy' });

export const quoteChips = (page: Page): Locator => page.locator('.cite-chips .cite-source > span');

export const questionField = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Otázka pre AI' });

export const assertBarInWindow = async (page: Page): Promise<void> => {
  await askBar(page).waitFor();
  const box = await askBar(page).boundingBox();
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  assert.ok(box !== null && box.x >= 0 && box.y >= 0, 'the button starts in the window');
  assert.ok(box.x + box.width <= size.width, 'the button is not cut on the right');
  assert.ok(box.y + box.height <= size.height, 'the button is not cut at the bottom');
};

export const assertQuestionReady = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => document.activeElement?.id === 'chat-q');
};

export const askQuestion = async (page: Page, question: string): Promise<void> => {
  await questionField(page).fill(question);
  await questionField(page).press('Enter');
};
