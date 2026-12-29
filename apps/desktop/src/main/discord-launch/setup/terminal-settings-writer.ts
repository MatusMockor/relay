import type { BridgeConfig } from '@relay/discord-bridge';
import type { DiscordSettings, DiscordSettingsStore } from './discord-settings-store';
import type { IdentityReplacement } from './identity-replacement';
import { isSameIdentity, type NewSettings, type SettingsWriter } from './settings-writer';
import type { TerminalTakeover } from './terminal-takeover';

export interface TerminalSettingsDeps {
  readonly settings: Pick<DiscordSettingsStore, 'save'>;
  readonly takeover: Pick<TerminalTakeover, 'complete'>;
  readonly replacement: Pick<IdentityReplacement, 'run'>;
}

export class TerminalSettingsWriter implements SettingsWriter {
  constructor(
    private readonly deps: TerminalSettingsDeps,
    private readonly terminal: BridgeConfig,
  ) {}

  write(next: NewSettings, stored: DiscordSettings | null): Promise<void> {
    const { replacement, settings, takeover } = this.deps;
    return takeover.complete(this.terminal, next, (taken) => {
      const save = () => settings.save({ ...next, ...taken });
      return stored === null || isSameIdentity(stored, next) ? save() : replacement.run(save);
    });
  }
}
