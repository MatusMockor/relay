import type { Locator, Page } from 'playwright';
import { eventually } from '../greenmail/eventually';

const WAIT_MS = 10_000;

export const conversationPane = (page: Page): Locator =>
  page.getByRole('region', { name: 'Konverzácia', exact: true });

export const threadPane = (page: Page): Locator =>
  page.getByRole('complementary', { name: 'Vlákno', exact: true });

export const chatMessage = (pane: Locator, text: string): Locator =>
  pane.locator('article.cm', { hasText: text });

export const waitForMessage = (pane: Locator, text: string): Promise<void> =>
  chatMessage(pane, text).first().waitFor({ timeout: WAIT_MS });

const isInList = (message: Locator): Promise<boolean> =>
  message.evaluate((element) => {
    const list = element.closest('.cm-list')?.getBoundingClientRect();
    const { top, bottom } = element.getBoundingClientRect();
    return list !== undefined && top >= list.top && bottom <= list.bottom;
  });

export const isVisibleInList = (message: Locator): Promise<boolean> =>
  eventually(() => isInList(message), Boolean);

export const chatRow = (page: Page, conversation: string): Locator =>
  page.locator('.a-row.chat-row', {
    has: page.locator('.who-n', { hasText: conversation }),
  });

export const waitForMarked = (pane: Locator, text: string): Promise<void> =>
  pane.locator('.cm.marked', { hasText: text }).waitFor();

export const openMessageThread = async (page: Page, text: string): Promise<Locator> => {
  const message = chatMessage(conversationPane(page), text).first();
  await message.hover();
  await message.getByRole('button', { name: 'Odpovedať vo vlákne' }).click();
  const pane = threadPane(page);
  await waitForMessage(pane, text);
  return pane;
};

export const sendMessage = async (pane: Locator, composer: string, text: string): Promise<void> => {
  const field = pane.getByRole('textbox', { name: composer });
  await field.fill(text);
  await field.press('Enter');
  await waitForMessage(pane, text);
};

export const addReaction = async (page: Page, text: string, emoji: string): Promise<Locator> => {
  const message = chatMessage(conversationPane(page), text).first();
  await message.hover();
  await message.getByRole('button', { name: 'Pridať reakciu', exact: true }).click();
  const search = page.getByRole('combobox', { name: 'Hľadať emoji' });
  await search.fill(emoji);
  await search.press('Enter');
  return message.getByRole('button', { name: `Reakcia ${emoji}, počet 1`, pressed: true });
};

export const openMessageMenu = async (page: Page, text: string): Promise<void> => {
  const message = chatMessage(conversationPane(page), text).first();
  await message.hover();
  await message.getByRole('button', { name: 'Ďalšie akcie' }).click();
};
