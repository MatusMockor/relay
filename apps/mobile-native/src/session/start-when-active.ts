import { AppState, type EventSubscription } from 'react-native';

export type StopStarted = () => void;

export const startWhenActive = (start: () => StopStarted): StopStarted => {
  if (AppState.currentState === 'active') {
    return start();
  }
  let stopStarted: StopStarted | null = null;
  let subscription: EventSubscription | null = null;
  const stopListening = (): void => {
    subscription?.remove();
    subscription = null;
  };
  subscription = AppState.addEventListener('change', (state) => {
    if (state !== 'active' || subscription === null) {
      return;
    }
    stopListening();
    stopStarted = start();
  });
  return () => {
    stopListening();
    stopStarted?.();
  };
};
