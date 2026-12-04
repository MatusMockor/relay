import { App as CapacitorApp } from '@capacitor/app';
import { isExternalUrl } from '@relay/client/mail-html';
import type { MobilePlatform } from './MobilePlatform';

export class CapacitorMobilePlatform implements MobilePlatform {
  openExternal(url: string): void {
    if (!isExternalUrl(url)) {
      return;
    }
    window.open(url, '_blank', 'noopener');
  }

  onBackground(listener: () => void): () => void {
    let active = true;
    const registration = CapacitorApp.addListener('pause', () => {
      if (!active) {
        return;
      }
      listener();
    }).catch(() => null);
    return () => {
      if (!active) {
        return;
      }
      active = false;
      void registration.then((handle) => handle?.remove()).catch(() => undefined);
    };
  }
}
