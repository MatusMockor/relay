import type { Page } from 'playwright';

const REPEATS = 30;
const REPEAT_MS = 50;

export const holdKey = async (page: Page, key: string): Promise<void> => {
  for (let turn = 0; turn < REPEATS; turn += 1) {
    await page.keyboard.down(key);
    await page.waitForTimeout(REPEAT_MS);
  }
  await page.keyboard.up(key);
};
