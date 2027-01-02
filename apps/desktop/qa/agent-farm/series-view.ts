import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { main } from '../agent-work/work-view';
import { eventually } from '../greenmail/eventually';
import { button, FARM } from './farm-view';

const MOVE_MS = 20_000;

export class ClickCount {
  total = 0;

  async on(target: Locator): Promise<void> {
    this.total += 1;
    await target.click();
  }
}

export const seriesPlace = (page: Page, place: number, total: number): Locator =>
  main(page).getByText(`${String(place)} z ${String(total)}`, { exact: true });

export const openedNow = async (page: Page, titles: readonly string[]): Promise<string | null> => {
  const opened = await main(page).getByRole('heading').allInnerTexts();
  const previewed = await page.getByRole('complementary').getByRole('heading').allInnerTexts();
  const text = [...opened.slice(0, 2), ...previewed].join('\n');
  return titles.find((title) => text.includes(title)) ?? null;
};

export const waitUntilOpened = async (
  page: Page,
  title: string,
  titles: readonly string[],
): Promise<void> => {
  const shown = await eventually(
    () => openedNow(page, titles),
    (now) => now === title,
    MOVE_MS,
  );
  assert.equal(shown, title, 'the series opened the next run');
};

export const focusedText = (page: Page): Promise<string> =>
  page.evaluate(() => document.activeElement?.textContent.trim() ?? '');

const AFFIRMATIVE: readonly string[] = ['Schváliť', 'Povoliť raz', FARM.accept, 'Odpovedať'];

export const assertCalmFocus = async (page: Page): Promise<void> => {
  const text = await focusedText(page);
  assert.ok(!AFFIRMATIVE.includes(text), `the focus is on ${text} after an automatic move`);
};

export const skip = (page: Page): Locator => button(main(page), FARM.skip);

export const seriesSummary = (page: Page, solved: number, skipped: number): Locator =>
  page.getByText(`Vybavené ${String(solved)}, preskočené ${String(skipped)}`);
