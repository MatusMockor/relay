import { unwrap } from '@relay/client/local';
import type {
  DiscordLaunchCheck,
  DiscordLaunchRegistration,
  DiscordLaunchSaveInput,
  DiscordLaunchSaveResult,
  DiscordLaunchState,
  DiscordLaunchVerification,
  DiscordLaunchVerifyInput,
  RelayBridge,
} from '@relay/shared';
import type { LauncherAccountClient } from '../launcher/launcher-client';

export interface DiscordLaunchClient extends LauncherAccountClient {
  state(): Promise<DiscordLaunchState>;
  follow(listener: () => void): () => void;
  verify(input: DiscordLaunchVerifyInput): Promise<DiscordLaunchVerification>;
  save(input: DiscordLaunchSaveInput): Promise<DiscordLaunchSaveResult>;
  registerCommands(): Promise<DiscordLaunchRegistration>;
  setEnabled(enabled: boolean): Promise<DiscordLaunchState>;
  restart(): Promise<DiscordLaunchState>;
  doctor(): Promise<DiscordLaunchCheck[]>;
}

export const createDiscordLaunchClient = (bridge: RelayBridge): DiscordLaunchClient => {
  const state = () => unwrap(bridge.invoke('local.discordLaunch.state'));
  return {
    state,
    follow: (listener) =>
      bridge.subscribe('local.discordLaunch.changes', {
        onEvent: listener,
        onError: () => undefined,
      }),
    verify: (input) => unwrap(bridge.invoke('local.discordLaunch.verify', input)),
    save: (input) => unwrap(bridge.invoke('local.discordLaunch.save', input)),
    registerCommands: () => unwrap(bridge.invoke('local.discordLaunch.registerCommands')),
    setEnabled: (enabled) => unwrap(bridge.invoke('local.discordLaunch.setEnabled', { enabled })),
    restart: () => unwrap(bridge.invoke('local.discordLaunch.restart')),
    doctor: () => unwrap(bridge.invoke('local.discordLaunch.doctor')),
    connection: async () => (await state()).connection,
    signIn: ({ serverUrl, pairingCode }) =>
      unwrap(bridge.invoke('local.discordLaunch.signIn', { serverUrl, pairingCode })),
    cancelSignIn: () => unwrap(bridge.invoke('local.discordLaunch.cancelSignIn')),
    signOut: () => unwrap(bridge.invoke('local.discordLaunch.signOut')),
    models: () => unwrap(bridge.invoke('local.discordLaunch.models')),
    defaultModel: () => unwrap(bridge.invoke('local.discordLaunch.defaultModel')),
    setDefaultModel: (model) => unwrap(bridge.invoke('local.discordLaunch.setDefaultModel', model)),
  };
};
