import type { BrowserWindow } from 'electron';
import type { ElectronApplication, JSHandle, Page } from 'playwright';

const tellPage = (page: Page, state: DocumentVisibilityState): Promise<void> =>
  page.evaluate((visibility) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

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
  await tellPage(page, shown ? 'visible' : 'hidden');
};
