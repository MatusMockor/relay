import { isSourceVisible } from '@relay/shared';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';

export type MailPresence = 'loading' | 'shown' | 'hidden';

export const useMailPresence = (): MailPresence => {
  const { data, isPending } = useDeviceSettings();
  if (isPending) {
    return 'loading';
  }
  return data === undefined || isSourceVisible(data, 'mail') ? 'shown' : 'hidden';
};
