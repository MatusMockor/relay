import type { Page } from 'playwright';

const SETTLE_MS = 1_500;

const notices = (page: Page) => page.locator('.toast', { hasText: /sa neodoslal|ostal odložený/ });

export const returnedNotices = async (page: Page, expected: number): Promise<string[]> => {
  if (expected > 0) {
    await notices(page)
      .first()
      .waitFor()
      .catch(() => undefined);
  }
  await page.waitForTimeout(SETTLE_MS);
  return notices(page).locator('> span').allInnerTexts();
};

export const askReturned = async (page: Page): Promise<void> => {
  await notices(page).getByRole('button', { name: 'Otvoriť' }).click();
  await page.getByRole('alertdialog', { name: 'Otvoriť mail znova?' }).waitFor();
};

export const openedText = async (page: Page): Promise<string> => {
  const field = page.locator('#nm-t').or(page.getByRole('textbox', { name: 'Odpoveď' }));
  await field.first().waitFor();
  return field.first().inputValue();
};

export const openReturned = async (page: Page): Promise<string> => {
  await notices(page).getByRole('button', { name: 'Otvoriť' }).click();
  return openedText(page);
};

export const confirmReturned = async (page: Page): Promise<string> => {
  await page.getByRole('alertdialog').getByRole('button', { name: 'Otvoriť ako koncept' }).click();
  return openedText(page);
};
