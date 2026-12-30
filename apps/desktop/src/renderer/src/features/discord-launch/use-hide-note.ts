import type { SourceKey } from '@relay/shared';
import { useDiscordLaunchClient } from './use-discord-launch';

export const CHECKS_STOP_NOTE =
  'Kým je Discord skrytý, kontroly pravým klikom na správu nefungujú.';

export const useHideNote = (): ((source: SourceKey) => Promise<string | null>) => {
  const client = useDiscordLaunchClient();
  return async (source) => {
    if (source !== 'discord' || client === null) {
      return null;
    }
    const state = await client.state().catch(() => null);
    return state?.enabled === true ? CHECKS_STOP_NOTE : null;
  };
};
