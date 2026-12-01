import { describeError } from '@relay/client';
import { findCachedThread, queryKeys, useThreadAction } from '@relay/client/react';
import type { ThreadDetail, ThreadId, ThreadSummary } from '@relay/shared';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { showToast } from '../state/toast-store';

const isKnownUnread = (queryClient: QueryClient, threadId: ThreadId): boolean => {
  const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(threadId));
  const row = findCachedThread(queryClient, threadId);
  return detail?.thread.unread === true || row?.unread === true;
};

export const useMarkRead = (threadId: ThreadId, refreshed: ThreadSummary | null): void => {
  const queryClient = useQueryClient();
  const { mutateAsync } = useThreadAction();
  const [knownUnread] = useState(() => isKnownUnread(queryClient, threadId));
  const decided = useRef(false);
  useEffect(() => {
    if (decided.current || (!knownUnread && refreshed === null)) {
      return;
    }
    decided.current = true;
    if (!knownUnread && refreshed?.unread !== true) {
      return;
    }
    mutateAsync({ threadId, action: { type: 'markRead' } }).catch((error: unknown) => {
      showToast(describeError(error));
    });
  }, [threadId, knownUnread, refreshed, mutateAsync]);
};
