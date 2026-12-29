import type { ChatConnection, ChatConnectionId, ConnectChatInput } from '@relay/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { UserFacingError } from '../../errors';
import { dropCachedChatConnection, saveCachedChatConnection } from './chat-cache';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';

export interface ChatConnector {
  readonly isPending: boolean;
  connect(input: ConnectChatInput): Promise<ChatConnection>;
}

const switchedOff = () => new UserFacingError('Slack je v Relay vypnutý');

export const useConnectChat = (): ChatConnector => {
  const client = useChatClient();
  const queryClient = useQueryClient();
  const [isPending, setPending] = useState(false);
  const connect = async (input: ConnectChatInput): Promise<ChatConnection> => {
    if (client === null) {
      throw switchedOff();
    }
    setPending(true);
    try {
      const connection = await client.connect(input);
      saveCachedChatConnection(queryClient, connection);
      void queryClient.invalidateQueries({ queryKey: chatKeys.connections() });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations() });
      return connection;
    } finally {
      setPending(false);
    }
  };
  return { isPending, connect };
};

export const useDisconnectChat = () => {
  const client = useChatClient();
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (connectionId: ChatConnectionId) =>
      client === null ? Promise.reject(switchedOff()) : client.disconnect(connectionId),
    onSuccess: async (_result, connectionId) => {
      dropCachedChatConnection(queryClient, connectionId);
      await queryClient.invalidateQueries({ queryKey: chatKeys.all() });
    },
  });
};
