import type { UrlOpener } from '@relay/local-runtime';
import { shell } from 'electron';

export class ElectronUrlOpener implements UrlOpener {
  async open(url: string): Promise<void> {
    await shell.openExternal(url);
  }
}
