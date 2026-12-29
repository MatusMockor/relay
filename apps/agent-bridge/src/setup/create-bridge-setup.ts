import type { Environment } from '../config/env-file';
import type { ApplicationInspector } from './application-inspector';
import { DiscordApplicationInspector } from './discord-application-inspector';
import { FileSettingsRepository } from './file-settings-repository';
import { SaveSettings, type SettingsSaver } from './save-settings';
import type { SettingsRepository } from './settings-repository';
import { type SetupPaths, resolveSetupPaths } from './setup-paths';

export interface BridgeSetup {
  readonly paths: SetupPaths;
  readonly settings: Pick<SettingsRepository, 'load'>;
  readonly inspector: ApplicationInspector;
  readonly saver: SettingsSaver;
}

export interface BridgeSetupOptions {
  readonly env: Environment;
  readonly discordApiUrl?: string | undefined;
}

export const createBridgeSetup = ({ env, discordApiUrl }: BridgeSetupOptions): BridgeSetup => {
  const paths = resolveSetupPaths(env);
  const settings = new FileSettingsRepository(paths);
  return {
    paths,
    settings,
    inspector: new DiscordApplicationInspector(discordApiUrl),
    saver: new SaveSettings(settings),
  };
};
