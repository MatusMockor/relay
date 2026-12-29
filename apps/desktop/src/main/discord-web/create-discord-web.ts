import type { Logger } from '@relay/engine';
import type { UrlOpener } from '@relay/local-runtime';
import { DiscordWebPreferencesSchema } from '@relay/shared/ipc';
import { JsonFile } from '../storage/json-file';
import { DiscordWebController } from './discord-web-controller';
import type { DiscordWebHandlerDeps } from './discord-web-handlers';
import type {
  DiscordWebAccess,
  DiscordWebHost,
  DiscordWebProfile,
  DiscordWebView,
} from './discord-web-ports';
import { type DiscordFeatureSource, DiscordWebSwitches } from './discord-web-switches';

export interface DiscordWebInput<View extends DiscordWebView> {
  readonly deviceSettings: DiscordFeatureSource;
  readonly preferencesFile: string;
  readonly logger: Logger;
  readonly opener: UrlOpener;
  readonly currentHost: () => DiscordWebHost<View> | null;
  readonly createProfile: (access: DiscordWebAccess) => DiscordWebProfile<View>;
}

export interface DiscordWeb extends DiscordWebHandlerDeps {
  start(): Promise<void>;
  stop(): Promise<void>;
}

export const createDiscordWeb = <View extends DiscordWebView>(
  input: DiscordWebInput<View>,
): DiscordWeb => {
  const switches = new DiscordWebSwitches(
    input.deviceSettings,
    new JsonFile(input.preferencesFile, DiscordWebPreferencesSchema),
    input.logger,
  );
  const presenter = new DiscordWebController({
    access: switches,
    profile: input.createProfile(switches),
    opener: input.opener,
    currentHost: input.currentHost,
  });
  return {
    presenter,
    switches,
    start: () =>
      switches.start(() => {
        void presenter.release();
      }),
    stop: () => {
      switches.stop();
      return presenter.release();
    },
  };
};
