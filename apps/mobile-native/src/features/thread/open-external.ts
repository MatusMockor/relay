import { isExternalUrl } from '@relay/client/mail-html';
import type { UrlOpener } from '@relay/local-runtime';

export const openExternal = (urls: UrlOpener, url: string | null): void => {
  if (url === null || !isExternalUrl(url)) {
    return;
  }
  urls.open(url).catch(() => undefined);
};
