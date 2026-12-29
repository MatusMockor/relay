import type { ChatConversationId, ChatTs } from '@relay/shared';
import { useEffect, useState } from 'react';
import { requestThread, useThreadRequest } from '../state/thread-request-store';

export const useOpenThread = (conversationId: ChatConversationId) => {
  const [threadTs, setThreadTs] = useState<ChatTs | null>(null);
  const request = useThreadRequest(conversationId);
  useEffect(() => {
    if (request === null) {
      return;
    }
    setThreadTs(request.threadTs);
    requestThread(null);
  }, [request]);
  return [threadTs, setThreadTs] as const;
};
