import { useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAppServices } from '../../app/app-services';
import { recoverJournal } from './recover-journal';
import { singleFlight } from './single-flight';

export const useJournalRecovery = (): void => {
  const client = useClient();
  const queryClient = useQueryClient();
  const services = useAppServices();
  useEffect(() => {
    const recover = singleFlight(() =>
      recoverJournal({ client, queryClient, services }).catch((error: unknown) => {
        services.sends.log(`The send journal could not be recovered: ${String(error)}`);
      }),
    );
    if (AppState.currentState === 'active') {
      void recover();
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        return;
      }
      void recover();
    });
    return () => {
      subscription.remove();
    };
  }, [client, queryClient, services]);
};
