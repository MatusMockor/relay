import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import type { DiscordWebBounds, DiscordWebShowRequest, DiscordWebStatus } from '@relay/shared/ipc';

export interface DiscordWebPresenter {
  show(request: DiscordWebShowRequest): Promise<DiscordWebStatus>;
  setBounds(bounds: DiscordWebBounds): void;
  hide(): void;
  forget(): Promise<void>;
}

const OK = { ok: true as const };

export const createDiscordWebHandlers = (discord: DiscordWebPresenter): IpcInvokeHandlers => ({
  'app.discordWeb.show': async (request) => ({ status: await discord.show(request) }),
  'app.discordWeb.setBounds': (bounds) => {
    discord.setBounds(bounds);
    return OK;
  },
  'app.discordWeb.hide': () => {
    discord.hide();
    return OK;
  },
  'app.discordWeb.forget': async () => {
    await discord.forget();
    return OK;
  },
});
