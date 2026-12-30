import { isNotFound } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import { useEffect } from 'react';
import { setUi } from '../../state/ui-store';
import { appHistory } from '../history/app-history';

export const useMissingThreadFallback = (
  threadId: ThreadId | null,
  error: unknown,
  writing: boolean,
): void => {
  const missing = isNotFound(error);
  useEffect(() => {
    if (!missing || writing || threadId === null) {
      return;
    }
    appHistory.quietly(() => {
      setUi((state) =>
        state.openThreadId === threadId ? { openThreadId: null, reply: null } : {},
      );
    });
  }, [missing, writing, threadId]);
};
