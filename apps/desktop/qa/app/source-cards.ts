import type { Locator, Page } from 'playwright';
import { SOURCES_PAGE, type SourceName } from './names';

const actionOn = (page: Page, action: string, source: SourceName): Locator =>
  page.getByRole('main').getByRole('button', { name: `${action} ${source}`, exact: true });

export const connectButton = (page: Page, source: SourceName): Locator =>
  actionOn(page, SOURCES_PAGE.connect, source);

export const hideButton = (page: Page, source: SourceName): Locator =>
  actionOn(page, SOURCES_PAGE.hide, source);

export const showButton = (page: Page, source: SourceName): Locator =>
  actionOn(page, SOURCES_PAGE.show, source);

export const hideSource = async (page: Page, source: SourceName): Promise<void> => {
  await hideButton(page, source).click();
  await hideButton(page, source).waitFor({ state: 'detached' });
};

export const showSource = async (page: Page, source: SourceName): Promise<void> => {
  const reveal = page.getByRole('button', { name: SOURCES_PAGE.showHidden });
  if (!(await showButton(page, source).isVisible()) && (await reveal.count()) > 0) {
    await reveal.click();
  }
  await showButton(page, source).click();
  await hideButton(page, source).waitFor();
};
