import { ThreadActionSchema, type ThreadId, type ThreadSummary } from '@relay/shared';
import type { Mutation, QueryClient } from '@tanstack/react-query';

const marksRead =
  (threadId: ThreadId) =>
  ({ state }: Mutation): boolean => {
    const input: unknown = state.variables;
    if (typeof input !== 'object' || input === null) {
      return false;
    }
    if (!('threadId' in input) || !('action' in input) || input.threadId !== threadId) {
      return false;
    }
    return ThreadActionSchema.safeParse(input.action).data?.type === 'markRead';
  };

export const readSettledSnapshot = (
  queryClient: QueryClient,
  thread: ThreadSummary,
): ThreadSummary => {
  if (queryClient.isMutating({ predicate: marksRead(thread.id) }) === 0) {
    return thread;
  }
  return { ...thread, unread: false };
};
