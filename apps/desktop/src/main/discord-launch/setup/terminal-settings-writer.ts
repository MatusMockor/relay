import type { BridgeConfig } from '@relay/discord-bridge';
import type { DiscordSettings, DiscordSettingsStore } from './discord-settings-store';
import type { IdentityRetirement } from './identity-retirement';
import { isSameIdentity, type NewSettings, type SettingsWriter } from './settings-writer';
import type { TerminalTakeover } from './terminal-takeover';

export interface TerminalSettingsDeps {
  readonly settings: Pick<DiscordSettingsStore, 'save'>;
  readonly takeover: Pick<TerminalTakeover, 'complete'>;
  readonly retirement: Pick<IdentityRetirement, 'retire'>;
}

export class TerminalSettingsWriter implements SettingsWriter {
  constructor(
    private readonly deps: TerminalSettingsDeps,
    private readonly terminal: BridgeConfig,
  ) {}

  write(next: NewSettings, stored: DiscordSettings | null): Promise<void> {
    const { retirement, settings, takeover } = this.deps;
    return takeover.complete(this.terminal, async (taken) => {
      if (stored !== null && !isSameIdentity(stored, next)) {
        await retirement.retire();
      }
      await settings.save({ ...next, ...taken });
    });
  }
}
