import type { Locator, Page } from 'playwright';

export type SettingsTab =
  | 'messenger'
  | 'discord'
  | 't3'
  | 'hermes'
  | 'paperclip'
  | 'discordLaunch'
  | 'look'
  | 'notifications'
  | 'about'
  | 'automations';

const sheet = (page: Page): Locator => page.getByRole('dialog', { name: 'Nastavenia' });

export const openSettings = async (page: Page, tab: SettingsTab): Promise<Locator> => {
  const dialog = sheet(page);
  if ((await dialog.count()) === 0) {
    await page.keyboard.press('Control+,');
    await dialog.waitFor();
  }
  await dialog.locator(`#settings-tab-${tab}`).click();
  await dialog.locator(`#settings-tab-${tab}[aria-selected="true"]`).waitFor();
  return dialog.locator('#settings-panel');
};

export const closeSettings = async (page: Page): Promise<void> => {
  await sheet(page).getByRole('button', { name: 'Zavrieť nastavenia' }).click();
  await sheet(page).waitFor({ state: 'detached' });
};

export const setSwitch = async (panel: Locator, name: string, on: boolean): Promise<void> => {
  const control = panel.getByRole('switch', { name, exact: true });
  if ((await control.getAttribute('aria-checked')) === String(on)) {
    return;
  }
  await control.click();
  await panel.getByRole('switch', { name, exact: true, checked: on, disabled: false }).waitFor();
};

export const confirmDialog = async (page: Page, title: string, confirm: string): Promise<void> => {
  const dialog = page.getByRole('alertdialog', { name: title });
  await dialog.getByRole('button', { name: confirm }).click();
  await dialog.waitFor({ state: 'detached' });
};
