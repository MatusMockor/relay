import type { UrlOpener } from '@relay/local-runtime';
import type { WebContentsView } from 'electron';
import { contextMenuWindow, electronWindows } from '../native/context-menu-window';
import { createDiscordWeb, type DiscordWeb } from '../composition/discord-web';
import type { DiscordSettingsSource } from '../discord-web/discord-web-switches';
import { ElectronDiscordWebProfile } from '../discord-web/electron-discord-web-profile';

export interface ElectronDiscordWebInput {
  readonly deviceSettings: DiscordSettingsSource;
  readonly opener: UrlOpener;
}

export const electronDiscordWeb = (input: ElectronDiscordWebInput): DiscordWeb =>
  createDiscordWeb<WebContentsView>({
    ...input,
    currentHost: contextMenuWindow(electronWindows),
    createProfile: (access) => new ElectronDiscordWebProfile(access),
  });
