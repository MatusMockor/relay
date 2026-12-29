import type { UrlOpener } from '@relay/local-runtime';
import { DiscordWebController } from '../discord-web/discord-web-controller';
import type { DiscordWebHandlerDeps } from '../discord-web/discord-web-handlers';
import type {
  DiscordWebAccess,
  DiscordWebHost,
  DiscordWebProfile,
  DiscordWebView,
} from '../discord-web/discord-web-ports';
import {
  type DiscordSettingsSource,
  DiscordWebSwitches,
} from '../discord-web/discord-web-switches';

export interface DiscordWebInput<View extends DiscordWebView> {
  readonly deviceSettings: DiscordSettingsSource;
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
  const switches = new DiscordWebSwitches(input.deviceSettings);
  const presenter = new DiscordWebController({
    access: switches,
    profile: input.createProfile(switches),
    opener: input.opener,
    currentHost: input.currentHost,
  });
  return {
    presenter,
    access: switches,
    start: () =>
      switches.start(() => {
        void presenter.release();
      }),
    stop: () => {
      switches.stop();
      return presenter.stop();
    },
  };
};
