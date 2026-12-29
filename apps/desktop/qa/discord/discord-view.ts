import type { WebContentsView } from 'electron';
import type { ElectronApplication, Page } from 'playwright';

export interface DiscordViewFacts {
  readonly url: string;
  readonly visible: boolean;
  readonly bounds: Readonly<Record<'x' | 'y' | 'width' | 'height', number>>;
  readonly text: string;
}

export const discordView = (electron: ElectronApplication): Promise<DiscordViewFacts | null> =>
  electron.evaluate(async ({ BrowserWindow }) => {
    const children = BrowserWindow.getAllWindows()[0]?.contentView.children ?? [];
    const view = children.find(
      (child): child is WebContentsView =>
        'webContents' in child &&
        (child as WebContentsView).webContents.getURL().startsWith('https://discord.com/'),
    );
    if (view === undefined) {
      return null;
    }
    const text: unknown = await view.webContents.executeJavaScript('document.body.innerText');
    return {
      url: view.webContents.getURL(),
      visible: view.getVisible(),
      bounds: view.getBounds(),
      text: String(text),
    };
  });

export const clickOutsideLink = (electron: ElectronApplication): Promise<void> =>
  electron.evaluate(async ({ webContents }) => {
    const contents = webContents
      .getAllWebContents()
      .find((candidate) => candidate.getURL().startsWith('https://discord.com/'));
    await contents?.executeJavaScript('document.getElementById("outside").click()', true);
  });

export const frameBounds = (page: Page): Promise<DiscordViewFacts['bounds']> =>
  page.locator('.dw-frame').evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left, y: top, width, height };
  });
