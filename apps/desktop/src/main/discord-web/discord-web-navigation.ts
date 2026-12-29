import type { UrlOpener } from '@relay/local-runtime';
import { isDiscordWebOrigin } from '@relay/shared/ipc';
import { isSafeExternalUrl } from '../window/external-links';

export interface DiscordNavigation {
  readonly url: string;
  readonly isMainFrame: boolean;
  preventDefault(): void;
}

export interface DiscordNavigationContents {
  setWindowOpenHandler(handler: (details: { readonly url: string }) => { action: 'deny' }): void;
  on(
    event: 'will-navigate' | 'will-redirect',
    listener: (navigation: DiscordNavigation) => void,
  ): unknown;
}

export type DiscordNavigationDecision = 'stay' | 'browser' | 'block';

export const decideDiscordNavigation = (
  url: string,
  isMainFrame: boolean,
): DiscordNavigationDecision => {
  if (!isMainFrame || isDiscordWebOrigin(url)) {
    return 'stay';
  }
  return isSafeExternalUrl(url) ? 'browser' : 'block';
};

export const routeDiscordNavigation = (
  contents: DiscordNavigationContents,
  opener: UrlOpener,
): void => {
  const openInBrowser = (url: string): void => {
    if (!isSafeExternalUrl(url)) {
      return;
    }
    opener.open(url).catch(() => undefined);
  };
  const guard = (navigation: DiscordNavigation): void => {
    if (decideDiscordNavigation(navigation.url, navigation.isMainFrame) === 'stay') {
      return;
    }
    navigation.preventDefault();
    openInBrowser(navigation.url);
  };
  contents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', guard);
  contents.on('will-redirect', guard);
};
