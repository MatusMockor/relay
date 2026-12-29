import type { Logger } from '@relay/engine';
import type { UrlOpener } from '@relay/local-runtime';
import type { WebContentsView } from 'electron';
import { contextMenuWindow, electronWindows } from '../native/context-menu-window';
import { createDiscordWeb, type DiscordWeb } from './create-discord-web';
import type { DiscordFeatureSource } from './discord-web-switches';
import { ElectronDiscordWebProfile } from './electron-discord-web-profile';

export interface ElectronDiscordWebInput {
  readonly deviceSettings: DiscordFeatureSource;
  readonly preferencesFile: string;
  readonly logger: Logger;
  readonly opener: UrlOpener;
}

export const electronDiscordWeb = (input: ElectronDiscordWebInput): DiscordWeb =>
  createDiscordWeb<WebContentsView>({
    ...input,
    currentHost: contextMenuWindow(electronWindows),
    createProfile: (access) => new ElectronDiscordWebProfile(access),
  });
