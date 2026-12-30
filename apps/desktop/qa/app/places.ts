import type { Page } from 'playwright';
import { WORKSPACE_OF } from '../slack/slack-seed';
import { NEXT, SIDEBAR, SOURCES, SOURCES_PAGE, UNIFIED } from './names';
import { runPaletteCommand } from './palette';
import { openInside, openSidebarFolder } from './sidebar';

export const nextList = (page: Page) => page.getByRole('region', { name: NEXT.title, exact: true });

export const waitForStart = (page: Page): Promise<void> => nextList(page).waitFor();

export const openNext = async (page: Page): Promise<void> => {
  await openSidebarFolder(page, SIDEBAR.next);
  await waitForStart(page);
};

export const openMail = (page: Page): Promise<void> => openSidebarFolder(page, SOURCES.mail);

export const openInbox = (page: Page): Promise<void> =>
  openInside(page, SOURCES.mail, SIDEBAR.inbox);

export const openConversation = (page: Page, name: keyof typeof WORKSPACE_OF): Promise<void> =>
  openInside(page, WORKSPACE_OF[name], name);

export const openShortcut = (page: Page, name: string): Promise<void> =>
  openInside(page, SOURCES.discord, name);

export const openAllAgents = (page: Page): Promise<void> =>
  openSidebarFolder(page, SIDEBAR.allAgents);

export const openUnified = (page: Page): Promise<void> => runPaletteCommand(page, UNIFIED);

export const openSourcesPage = async (page: Page): Promise<void> => {
  await openSidebarFolder(page, SIDEBAR.manage);
  await page.getByRole('heading', { name: SOURCES_PAGE.title }).waitFor();
};
