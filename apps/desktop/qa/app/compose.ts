import type { Page } from 'playwright';
import { openThread } from './thread-view';

export interface NewMail {
  readonly to: string;
  readonly subject: string;
  readonly body: string;
}

const composer = (page: Page) => page.getByRole('dialog', { name: 'Nová správa' });

export const writeMail = async (page: Page, mail: NewMail): Promise<void> => {
  await page
    .getByRole('button', { name: /^Napísať/ })
    .first()
    .click();
  await composer(page).waitFor();
  await page.locator('#nm-to').fill(mail.to);
  await page.keyboard.press('Enter');
  await page.locator('#nm-subj').fill(mail.subject);
  await page.locator('#nm-t').fill(mail.body);
};

export const writeReply = async (page: Page, subject: string, body: string): Promise<void> => {
  await openThread(page, subject);
  await page.keyboard.press('r');
  await page.getByRole('textbox', { name: 'Odpoveď' }).fill(body);
};

export const sendWritten = async (page: Page): Promise<void> => {
  await page.keyboard.press('Control+Enter');
  await page.locator('.toasts', { hasText: 'Odosiela sa' }).waitFor();
};
