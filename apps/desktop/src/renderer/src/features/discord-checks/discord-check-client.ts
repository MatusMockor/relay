import { unwrap } from '@relay/client/local';
import type { DiscordCheck, RelayBridge } from '@relay/shared';

export interface DiscordCheckClient {
  list(): Promise<DiscordCheck[]>;
  follow(listener: () => void, onClosed: () => void): () => void;
}

export const createDiscordCheckClient = (bridge: RelayBridge): DiscordCheckClient => ({
  list: () => unwrap(bridge.invoke('local.discordChecks.list')),
  follow: (listener, onClosed) =>
    bridge.subscribe('local.discordChecks.changes', {
      onEvent: listener,
      onEnd: onClosed,
      onError: onClosed,
    }),
});
