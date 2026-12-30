import { readLaunchHistory } from '@relay/discord-bridge';
import type { Clock } from '@relay/engine';
import type { DiscordCheck } from '@relay/shared/domain';
import type { DataFolders } from '../setup/data-folders';
import type { DiscordSettingsStore } from '../setup/discord-settings-store';
import { toDiscordCheck } from './discord-check-mapper';

const RECENT_MS = 14 * 24 * 60 * 60_000;
const MAX_CHECKS = 50;

export interface DiscordChecksDeps {
  readonly settings: Pick<DiscordSettingsStore, 'load'>;
  readonly folders: Pick<DataFolders, 'pathOf'>;
  readonly clock: Clock;
}

export class DiscordChecks {
  constructor(private readonly deps: DiscordChecksDeps) {}

  async list(): Promise<DiscordCheck[]> {
    const { clock, folders, settings } = this.deps;
    const saved = await settings.load();
    if (saved === null) {
      return [];
    }
    const entries = await readLaunchHistory(folders.pathOf(saved.dataFolder), {
      since: new Date(clock.now().getTime() - RECENT_MS),
      limit: MAX_CHECKS,
    });
    return entries.flatMap((entry) => toDiscordCheck(entry) ?? []);
  }
}
