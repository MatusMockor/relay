import type { BrowserWindow } from 'electron';
import type { ElectronApplication, JSHandle, Page } from 'playwright';

export const setWindowShown = async (
  electron: ElectronApplication,
  page: Page,
  shown: boolean,
): Promise<void> => {
  const handle = (await electron.browserWindow(page)) as JSHandle<BrowserWindow>;
  await handle.evaluate((browserWindow, isShown) => {
    if (isShown) {
      browserWindow.show();
      return;
    }
    browserWindow.hide();
  }, shown);
  await page.waitForFunction(
    (wanted) => document.visibilityState === wanted,
    shown ? 'visible' : 'hidden',
    { polling: 100 },
  );
};
