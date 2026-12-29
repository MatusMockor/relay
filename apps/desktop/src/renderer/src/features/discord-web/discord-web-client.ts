import { MailClientError } from '@relay/client';
import type {
  DiscordWebBounds,
  DiscordWebPreferences,
  DiscordWebShowRequest,
  DiscordWebStatus,
  IpcResult,
  RelayBridge,
} from '@relay/shared';

export interface DiscordWebClient {
  show(request: DiscordWebShowRequest): Promise<DiscordWebStatus>;
  setBounds(bounds: DiscordWebBounds): void;
  hide(): void;
  forget(): Promise<void>;
  preferences(): Promise<DiscordWebPreferences>;
  setPreferences(preferences: DiscordWebPreferences): Promise<DiscordWebPreferences>;
}

const unwrap = async <T>(result: Promise<IpcResult<T>>): Promise<T> => {
  const settled = await result;
  if (!settled.ok) {
    throw new MailClientError(settled.error);
  }
  return settled.data;
};

export const createDiscordWebClient = (bridge: RelayBridge): DiscordWebClient => ({
  show: (request) =>
    unwrap(bridge.invoke('app.discordWeb.show', request)).then(
      (result) => result.status,
      () => 'failed',
    ),
  setBounds: (bounds) => {
    void bridge.invoke('app.discordWeb.setBounds', bounds);
  },
  hide: () => {
    void bridge.invoke('app.discordWeb.hide');
  },
  forget: async () => {
    await unwrap(bridge.invoke('app.discordWeb.forget'));
  },
  preferences: () => unwrap(bridge.invoke('app.discordWeb.preferences')),
  setPreferences: (preferences) =>
    unwrap(bridge.invoke('app.discordWeb.setPreferences', preferences)),
});
