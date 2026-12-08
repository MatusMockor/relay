import { isNotFound } from '@relay/client';
import { useThreadLoad } from '@relay/client/react';
import type { ThreadDetail, ThreadId } from '@relay/shared';
import { isRemovedThreadError } from '../accounts/removal-texts';
import { useRemovedAccounts } from '../accounts/use-visible-accounts';

export interface VisibleThread {
  readonly detail: ThreadDetail | null;
  readonly removed: boolean;
  readonly error: unknown;
  readonly isFetching: boolean;
  readonly refetch: () => Promise<unknown>;
}

export const useVisibleThread = (threadId: ThreadId): VisibleThread => {
  const { data, error, isFetching, refetch } = useThreadLoad(threadId);
  const removedAccounts = useRemovedAccounts();
  const loaded = isNotFound(error) ? null : (data ?? null);
  const removed =
    isRemovedThreadError(error) ||
    (loaded !== null && removedAccounts.has(loaded.thread.accountId));
  return { detail: removed ? null : loaded, removed, error, isFetching, refetch };
};
