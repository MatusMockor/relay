import type { Page } from 'playwright';
import { openThread } from '../app/thread-view';
import { assertTopBarFits } from '../app/top-bar';
import { resizeWindow } from '../app/window-size';
import { takeThemed } from '../capture/themed-shots';
import { HTML_SUBJECT } from './marked-mails';
import type { SelectionContext } from './selection-context';

const HEIGHT = 600;
const WIDTHS = [960, 1100, 1280, 1440] as const;
const PANELS = ['Skryť pravý panel', 'Zobraziť priečinky', 'Zobraziť pravý panel'] as const;

const press = async (page: Page, name: string): Promise<void> => {
  const button = page.locator('.a-top').getByRole('button', { name, exact: true });
  if ((await button.count()) > 0) {
    await button.click();
  }
};

export const fitTopBar = async (context: SelectionContext): Promise<void> => {
  const { app, check, page } = context;
  await check.attempt('the search leaves room for the mail actions', async () => {
    await page.keyboard.press('g');
    await page.keyboard.press('i');
    await openThread(page, HTML_SUBJECT);
    await resizeWindow(app.electron, page, { width: 960, height: HEIGHT });
    await takeThemed(context, 'open mail 960');
    await assertTopBarFits(page, '960');
    for (const panel of PANELS) {
      await press(page, panel);
      for (const width of WIDTHS) {
        await resizeWindow(app.electron, page, { width, height: HEIGHT });
        await assertTopBarFits(page, `${String(width)} ${panel}`);
      }
    }
  });
};
