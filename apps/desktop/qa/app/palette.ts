import assert from 'node:assert/strict';
import type { Page } from 'playwright';

const COMMAND_DIALOG = { name: 'Príkazy' } as const;
const MOST_STEPS = 60;

export const runPaletteCommand = async (page: Page, label: string): Promise<void> => {
  await page.keyboard.press('Control+K');
  const dialog = page.getByRole('dialog', COMMAND_DIALOG);
  await dialog.waitFor();
  await dialog.getByRole('combobox', { name: 'Hľadať príkaz' }).fill(label);
  const wanted = dialog
    .getByRole('listbox', { name: 'Výsledky' })
    .getByRole('option')
    .filter({ hasText: label })
    .first();
  await wanted.waitFor();
  const isActive = async (): Promise<boolean> =>
    (await wanted.getAttribute('aria-selected')) === 'true';
  for (let step = 0; step < MOST_STEPS && !(await isActive()); step += 1) {
    await page.keyboard.press('ArrowDown');
  }
  assert.ok(await isActive(), `the arrows reach ${label}`);
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'detached' });
};

export const pickMoveTarget = async (page: Page, target: string): Promise<void> => {
  const dialog = page.getByRole('dialog', { name: 'Presunúť do' });
  await dialog.waitFor();
  await dialog.getByRole('textbox', { name: 'Hľadať priečinok' }).fill(target);
  await dialog.getByRole('option', { name: target }).first().click();
  await dialog.waitFor({ state: 'detached' });
};

const typeSearch = async (page: Page, query: string): Promise<void> => {
  await page.keyboard.press('/');
  const input = page.getByRole('combobox', { name: /Hľadať/ });
  await input.waitFor();
  await input.fill(query);
  await page
    .getByRole('listbox', { name: 'Výsledky hľadania' })
    .locator('[role="option"]')
    .first()
    .waitFor();
};

export const showAllResults = (page: Page): Promise<void> => page.keyboard.press('Control+Enter');

export const searchHits = async (page: Page, query: string): Promise<string[]> => {
  await typeSearch(page, query);
  const local = page.locator('[role="group"][aria-label="Maily"][aria-busy="false"]');
  await local.waitFor();
  return (await local.locator('.spal-row .s').allInnerTexts()).map((text) => text.trim());
};

export const searchMail = async (page: Page, query: string): Promise<void> => {
  await typeSearch(page, query);
  await showAllResults(page);
};
