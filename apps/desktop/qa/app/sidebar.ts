import type { Locator, Page } from 'playwright';
import { SIDEBAR } from './names';

export const sidebar = (page: Page): Locator =>
  page.getByRole('navigation', { name: SIDEBAR.region, exact: true });

export const sidebarEntry = (page: Page, name: string): Locator =>
  sidebar(page)
    .getByRole('button')
    .filter({ has: page.getByText(name, { exact: true }) })
    .first();

export const sidebarBadge = (page: Page, name: string): Locator =>
  sidebarEntry(page, name).locator('.n');

export const openSidebarFolder = (page: Page, name: string): Promise<void> =>
  sidebarEntry(page, name).click();

export const openInside = async (page: Page, parent: string, name: string): Promise<void> => {
  if (!(await sidebarEntry(page, name).isVisible())) {
    await openSidebarFolder(page, parent);
  }
  await openSidebarFolder(page, name);
};

export const listedEntries = async (
  page: Page,
  names: readonly string[],
): Promise<readonly string[]> => {
  const shown = await Promise.all(names.map((name) => sidebarEntry(page, name).count()));
  return names.filter((_name, index) => shown[index] !== 0);
};
