import { ForbiddenError } from '@relay/engine';
import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import type {
  DiscordWebBounds,
  DiscordWebPreferences,
  DiscordWebShowRequest,
  DiscordWebStatus,
} from '@relay/shared/ipc';

export interface DiscordWebPresenter {
  show(request: DiscordWebShowRequest): Promise<DiscordWebStatus>;
  setBounds(bounds: DiscordWebBounds): void;
  hide(): void;
  forget(): Promise<void>;
}

export interface DiscordWebPreferenceStore {
  enabled(): boolean;
  preferences(): DiscordWebPreferences;
  update(preferences: DiscordWebPreferences): Promise<DiscordWebPreferences>;
}

export interface DiscordWebHandlerDeps {
  readonly presenter: DiscordWebPresenter;
  readonly switches: DiscordWebPreferenceStore;
}

const OK = { ok: true as const };

export const createDiscordWebHandlers = ({
  presenter,
  switches,
}: DiscordWebHandlerDeps): IpcInvokeHandlers => {
  const requireEnabled = (): void => {
    if (switches.enabled()) {
      return;
    }
    throw new ForbiddenError('Discord je vypnutý');
  };
  return {
    'app.discordWeb.show': async (request) => ({ status: await presenter.show(request) }),
    'app.discordWeb.setBounds': (bounds) => {
      presenter.setBounds(bounds);
      return OK;
    },
    'app.discordWeb.hide': () => {
      presenter.hide();
      return OK;
    },
    'app.discordWeb.forget': async () => {
      requireEnabled();
      await presenter.forget();
      return OK;
    },
    'app.discordWeb.preferences': () => {
      requireEnabled();
      return switches.preferences();
    },
    'app.discordWeb.setPreferences': (preferences) => {
      requireEnabled();
      return switches.update(preferences);
    },
  };
};
