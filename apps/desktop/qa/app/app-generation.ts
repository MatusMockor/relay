import type { Page } from 'playwright';
import { closeLayers } from './layers';
import { SOURCES, SOURCES_PAGE } from './names';
import { openInbox } from './places';
import { connectButton } from './source-cards';

export interface AppGeneration {
  openAccountForm(page: Page): Promise<void>;
  showInbox(page: Page): Promise<void>;
}

const LEGACY_ACCOUNT_STEP = 'Pridať e-mailový účet';

export const startWithoutServer = (page: Page): Promise<void> =>
  page.getByRole('button', { name: /Pokračovať bez účtu/ }).click();

export const startOnSources = async (page: Page): Promise<void> => {
  await startWithoutServer(page);
  await page.getByRole('heading', { name: SOURCES_PAGE.title }).waitFor();
};

export const currentApp: AppGeneration = {
  openAccountForm: async (page) => {
    await startOnSources(page);
    await connectButton(page, SOURCES.mail).click();
    await page.locator('#acc-f-email').waitFor();
  },
  showInbox: async (page) => {
    await closeLayers(page);
    await openInbox(page);
  },
};

export const legacyApp: AppGeneration = {
  openAccountForm: async (page) => {
    await startWithoutServer(page);
    await page.getByRole('heading', { name: LEGACY_ACCOUNT_STEP }).waitFor();
  },
  showInbox: () => Promise.resolve(),
};
