import type { Page } from 'playwright';
import { closeSettings, openSettings } from './settings';

export const followSystemTheme = async ({ page }: { readonly page: Page }): Promise<void> => {
  const panel = await openSettings(page, 'look');
  await panel.getByRole('radio', { name: 'Podľa systému' }).click();
  await closeSettings(page);
};
