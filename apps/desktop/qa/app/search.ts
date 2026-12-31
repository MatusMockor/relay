import type { Locator, Page } from 'playwright';

const searchDialog = (page: Page): Locator => page.getByRole('dialog', { name: /^Hľadať / });

export const searchField = (page: Page): Locator => searchDialog(page).getByRole('combobox');

export const openSearch = async (page: Page, query: string): Promise<void> => {
  await page.keyboard.press('Control+F');
  const input = searchField(page);
  await input.waitFor();
  await input.fill(query);
};

export const searchOption = (page: Page, section: string, text = ''): Locator =>
  searchDialog(page)
    .getByRole('group', { name: section, exact: true })
    .getByRole('option')
    .filter({ hasText: text });

export const searchPlace = (page: Page, name: string, chosen = true): Locator =>
  searchDialog(page)
    .getByRole('group', { name: 'Kde hľadať' })
    .getByRole('button', { name, exact: true, pressed: chosen });

export const foundAnywhere = (page: Page, text: string): Locator =>
  searchDialog(page).getByRole('option').filter({ hasText: text }).first();
