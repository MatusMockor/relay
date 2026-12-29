import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { applyChatEvent } from './chat-cache';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';

export const useChatSync = (): void => {
  const client = useChatClient();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (client === null) {
      queryClient.removeQueries({ queryKey: chatKeys.all() });
      return undefined;
    }
    return client.subscribe((event) => {
      applyChatEvent(queryClient, event);
    });
  }, [client, queryClient]);
};
