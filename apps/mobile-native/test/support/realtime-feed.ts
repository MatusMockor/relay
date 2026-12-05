import { EventBus, type MailClient } from '@relay/client';
import type { RealtimeEvent } from '@relay/shared';
import { act } from '@testing-library/react-native';

export interface RealtimeFeed {
  readonly client: MailClient;
  readonly emit: (event: RealtimeEvent) => Promise<void>;
}

export const withRealtimeFeed = (client: MailClient): RealtimeFeed => {
  const bus = new EventBus<RealtimeEvent>();
  return {
    client: {
      ...client,
      subscribe: (listener) => {
        const fromClient = client.subscribe(listener);
        const fromFeed = bus.subscribe(listener);
        return () => {
          fromClient();
          fromFeed();
        };
      },
    },
    emit: (event) =>
      act(() => {
        bus.emit(event);
      }),
  };
};
