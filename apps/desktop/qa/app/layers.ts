import type { Page } from 'playwright';

const LAYERS = '[role="dialog"], [role="alertdialog"], [role="menu"]';
const MOST_LAYERS = 4;

export const openLayers = (page: Page): Promise<number> => page.locator(LAYERS).count();

export const closeLayers = async (page: Page): Promise<void> => {
  for (let turn = 0; turn < MOST_LAYERS && (await openLayers(page)) > 0; turn += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
};
