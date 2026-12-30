import { ForbiddenError } from '@relay/engine';
import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import type { DiscordWebBounds, DiscordWebShowRequest, DiscordWebStatus } from '@relay/shared/ipc';
import type { DiscordWebAccess } from './discord-web-ports';

export interface DiscordWebPresenter {
  show(request: DiscordWebShowRequest): Promise<DiscordWebStatus>;
  setBounds(bounds: DiscordWebBounds): void;
  hide(): void;
  forget(): Promise<void>;
}

export interface DiscordWebHandlerDeps {
  readonly presenter: DiscordWebPresenter;
  readonly access: Pick<DiscordWebAccess, 'enabled'>;
}

const OK = { ok: true as const };

export const createDiscordWebHandlers = ({
  presenter,
  access,
}: DiscordWebHandlerDeps): IpcInvokeHandlers => {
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
      if (!access.enabled()) {
        throw new ForbiddenError('Discord je v Relay skrytý.');
      }
      await presenter.forget();
      return OK;
    },
  };
};
