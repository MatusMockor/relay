import {
  type DiscordSettings,
  defaultDiscordSettings,
  type DiscordShortcut,
  isSourceVisible,
} from '@relay/shared';
import { useDeviceSettings } from './use-device-settings';

const NO_DISCORD: DiscordSettings = defaultDiscordSettings();

export const useDiscordSettings = (): DiscordSettings =>
  useDeviceSettings().data?.discord ?? NO_DISCORD;

export const useDiscordShortcuts = (): readonly DiscordShortcut[] => {
  const { data } = useDeviceSettings();
  return data !== undefined && isSourceVisible(data, 'discord')
    ? data.discord.shortcuts
    : NO_DISCORD.shortcuts;
};

export const useDiscordShortcut = (shortcutId: string): DiscordShortcut | null =>
  useDiscordShortcuts().find((shortcut) => shortcut.id === shortcutId) ?? null;
