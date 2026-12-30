import assert from 'node:assert/strict';
import { holdKey } from '../app/held-key';
import { openNext } from '../app/places';
import { foundAnywhere, openSearch, searchField } from '../app/search';
import type { HubContext } from './hub-context';
import { RUNS } from './hub-world';

const SETTLE_MS = 1_500;

const openedCount = async ({ guard }: HubContext): Promise<number> => (await guard.opened()).length;

const assertNothingOpened = async (context: HubContext, before: number): Promise<void> => {
  const { page } = context;
  await foundAnywhere(page, RUNS.working).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  assert.ok(await searchField(page).isVisible(), 'the search stays open');
  assert.equal(await openedCount(context), before);
};

const openWithNextPress = async (context: HubContext, before: number): Promise<void> => {
  const { page } = context;
  await page.keyboard.press('Enter');
  await searchField(page).waitFor({ state: 'detached' });
  await page.waitForTimeout(SETTLE_MS);
  assert.equal(await openedCount(context), before + 1);
};

export const holdEnterInSearch = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('Enter held in the palette only hands the text to the search', async () => {
    await openNext(page);
    const before = await openedCount(context);
    await page.keyboard.press('Control+K');
    await page.getByRole('combobox', { name: 'Hľadať príkaz' }).waitFor();
    await page.keyboard.type(RUNS.working);
    await holdKey(page, 'Enter');
    await assertNothingOpened(context, before);
    await context.screenshot('search after a held Enter');
    await openWithNextPress(context, before);
  });
  await check.attempt('Enter held on a recent search only fills it in', async () => {
    await openNext(page);
    const before = await openedCount(context);
    await openSearch(page, '');
    await holdKey(page, 'Enter');
    assert.equal(await searchField(page).inputValue(), RUNS.working);
    await assertNothingOpened(context, before);
    await openWithNextPress(context, before);
  });
};
