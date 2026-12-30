import { unwrap } from '@relay/client/local';
import type { DiscordCheck, RelayBridge } from '@relay/shared';

export interface DiscordCheckClient {
  list(): Promise<DiscordCheck[]>;
  follow(listener: () => void): () => void;
}

export const createDiscordCheckClient = (bridge: RelayBridge): DiscordCheckClient => ({
  list: () => unwrap(bridge.invoke('local.discordChecks.list')),
  follow: (listener) =>
    bridge.subscribe('local.discordChecks.changes', {
      onEvent: listener,
      onError: () => undefined,
    }),
});
