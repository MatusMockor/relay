import { chatConversationTitle, describeError } from '@relay/client';
import { useMarkChatRead } from '@relay/client/react';
import { showToast } from '../../state/toast-store';
import type { ConversationItem } from '../mail/list-items';

export interface ConversationCommands {
  readonly markRead: (item: ConversationItem) => void;
}

export const useConversationCommands = (): ConversationCommands => {
  const mutation = useMarkChatRead();
  return {
    markRead: ({ connection, conversation }) => {
      if (!connection.canWrite) {
        showToast('Slack je pripojený len na čítanie, označ konverzáciu priamo v Slacku');
        return;
      }
      if (conversation.latest === null || conversation.unreadCount === 0) {
        showToast('Konverzácia je už prečítaná');
        return;
      }
      const title = chatConversationTitle(conversation);
      mutation.mutate(
        { conversationId: conversation.id, ts: conversation.latest.ts },
        {
          onSuccess: () => {
            showToast(`Prečítané: ${title}`);
          },
          onError: (error) => {
            showToast(`Slack to neprijal: ${describeError(error)}`);
          },
        },
      );
    },
  };
};
