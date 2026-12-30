import { describeError } from '@relay/client';
import type { DiscordShortcut } from '@relay/shared';
import { useSaveDeviceSettings } from '../../data/hooks/use-device-settings';
import { showToast } from '../../state/toast-store';

export type StoreShortcuts = (
  shortcuts: readonly DiscordShortcut[],
  message: string,
) => Promise<boolean>;

export const useStoreShortcuts = (): StoreShortcuts => {
  const save = useSaveDeviceSettings();
  return async (shortcuts, message) => {
    try {
      await save({ discord: { shortcuts: [...shortcuts] } });
      showToast(message);
      return true;
    } catch (error) {
      showToast(describeError(error));
      return false;
    }
  };
};
