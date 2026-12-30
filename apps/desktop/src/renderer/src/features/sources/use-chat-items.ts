import { useChatConnections, useChatConversations, useChatEnabled } from '@relay/client/react';
import { useMemo } from 'react';
import { useUiStore } from '../../state/ui-store';
import type { ConversationItem } from '../mail/list-items';
import { chatFolderItems } from './chat-folder-items';
import type { SourceStatus } from './merge-sources';
import { sourceStatusOf } from './source-status';

export interface ChatItems {
  readonly items: readonly ConversationItem[];
  readonly status: SourceStatus;
  readonly retry: () => void;
}

export const useChatItems = (): ChatItems => {
  const enabled = useChatEnabled();
  const folder = useUiStore((state) => state.folder);
  const query = useUiStore((state) => state.query);
  const connections = useChatConnections();
  const conversations = useChatConversations();
  const items = useMemo(
    () => chatFolderItems(folder, connections.data ?? [], conversations.data ?? [], query),
    [folder, connections.data, conversations.data, query],
  );
  return {
    items,
    status: enabled ? sourceStatusOf([connections, conversations]) : 'ready',
    retry: () => {
      void connections.refetch();
      void conversations.refetch();
    },
  };
};
