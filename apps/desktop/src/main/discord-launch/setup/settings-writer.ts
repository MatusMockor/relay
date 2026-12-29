import type { SetupDraft } from '@relay/discord-bridge';
import type { DataFolders } from './data-folders';
import type { DiscordSettings, DiscordSettingsStore } from './discord-settings-store';
import type { IdentityReplacement } from './identity-replacement';

export interface NewSettings extends SetupDraft {
  readonly applicationName: string;
}

export interface SettingsWriter {
  write(settings: NewSettings, stored: DiscordSettings | null): Promise<void>;
}

export interface EnteredSettingsDeps {
  readonly settings: Pick<DiscordSettingsStore, 'save'>;
  readonly folders: Pick<DataFolders, 'fresh'>;
  readonly replacement: Pick<IdentityReplacement, 'run'>;
}

export type Identity = Pick<SetupDraft, 'applicationId' | 'ownerId'>;

export const isSameIdentity = (one: Identity, other: Identity): boolean =>
  one.applicationId === other.applicationId && one.ownerId === other.ownerId;

export class EnteredSettingsWriter implements SettingsWriter {
  constructor(private readonly deps: EnteredSettingsDeps) {}

  async write(next: NewSettings, stored: DiscordSettings | null): Promise<void> {
    const { folders, replacement, settings } = this.deps;
    if (stored !== null && isSameIdentity(stored, next)) {
      await settings.save({ ...stored, ...next });
      return;
    }
    const save = () =>
      settings.save({
        ...next,
        replyStyle: null,
        t3ServerUrl: null,
        terminalDataDir: stored?.terminalDataDir ?? null,
        dataFolder: folders.fresh(),
      });
    await (stored === null ? save() : replacement.run(save));
  }
}
