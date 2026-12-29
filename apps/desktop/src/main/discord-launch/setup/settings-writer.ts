import type { SetupDraft } from '@relay/discord-bridge';
import type { DataFolders } from './data-folders';
import type { DiscordSettings, DiscordSettingsStore } from './discord-settings-store';
import type { IdentityRetirement } from './identity-retirement';

export interface NewSettings extends SetupDraft {
  readonly applicationName: string;
}

export interface SettingsWriter {
  write(settings: NewSettings, stored: DiscordSettings | null): Promise<void>;
}

export interface EnteredSettingsDeps {
  readonly settings: Pick<DiscordSettingsStore, 'save'>;
  readonly folders: Pick<DataFolders, 'fresh'>;
  readonly retirement: Pick<IdentityRetirement, 'retire'>;
}

export const isSameIdentity = (stored: DiscordSettings, next: SetupDraft): boolean =>
  stored.applicationId === next.applicationId && stored.ownerId === next.ownerId;

export class EnteredSettingsWriter implements SettingsWriter {
  constructor(private readonly deps: EnteredSettingsDeps) {}

  async write(next: NewSettings, stored: DiscordSettings | null): Promise<void> {
    const { folders, retirement, settings } = this.deps;
    if (stored !== null && isSameIdentity(stored, next)) {
      await settings.save({ ...stored, ...next });
      return;
    }
    if (stored !== null) {
      await retirement.retire();
    }
    await settings.save({
      ...next,
      replyStyle: null,
      t3ServerUrl: null,
      terminalDataDir: stored?.terminalDataDir ?? null,
      dataFolder: folders.fresh(),
    });
  }
}
