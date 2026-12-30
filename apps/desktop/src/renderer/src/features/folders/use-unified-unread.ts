import { isChatUnread } from '@relay/client';
import { useChatConnections, useChatConversations, useThreadList } from '@relay/client/react';
import { useMemo } from 'react';
import { listParamsOf, UNIFIED } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { chatFolderItems } from '../sources/chat-folder-items';
import { unreadOf } from './use-folder-counts';

export const useUnifiedUnread = (): number => {
  const scope = useUiStore((state) => state.scope);
  const mail = useThreadList({ ...listParamsOf(UNIFIED, scope, ''), unread: true });
  const connections = useChatConnections().data;
  const conversations = useChatConversations().data;
  const chat = useMemo(
    () =>
      chatFolderItems(UNIFIED, connections ?? [], conversations ?? [], '').filter((item) =>
        isChatUnread(item.conversation),
      ).length,
    [connections, conversations],
  );
  return unreadOf(mail) + chat;
};
