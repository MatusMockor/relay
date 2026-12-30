import { ForbiddenError } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import { isSourceVisible } from '@relay/shared/domain';

const DISCORD_HIDDEN_MESSAGE = 'Discord je v Relay skrytý.';

export const requireDiscord = async (
  deviceSettings: Pick<DeviceSettingsStore, 'get'>,
): Promise<void> => {
  if (!isSourceVisible(await deviceSettings.get(), 'discord')) {
    throw new ForbiddenError(DISCORD_HIDDEN_MESSAGE);
  }
};
