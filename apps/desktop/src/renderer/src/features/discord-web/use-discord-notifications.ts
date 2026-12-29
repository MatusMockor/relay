import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../../state/toast-store';
import type { DiscordWebClient } from './discord-web-client';

export interface DiscordNotifications {
  readonly enabled: boolean | null;
  readonly setEnabled: (enabled: boolean) => void;
}

export const useDiscordNotifications = (client: DiscordWebClient): DiscordNotifications => {
  const [enabled, setStored] = useState<boolean | null>(null);
  useEffect(() => {
    let current = true;
    client.preferences().then(
      (preferences) => {
        if (!current) {
          return;
        }
        setStored(preferences.notifications);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [client]);
  const setEnabled = useCallback(
    (notifications: boolean) => {
      client.setPreferences({ notifications }).then(
        (preferences) => {
          setStored(preferences.notifications);
        },
        () => {
          showToast('Nastavenie upozornení sa nepodarilo uložiť');
        },
      );
    },
    [client],
  );
  return { enabled, setEnabled };
};
