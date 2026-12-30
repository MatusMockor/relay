import { queryKeys } from '@relay/client/react';
import type { ThreadPage, ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { bestMatches } from './best-matches';

const MAX_THREADS = 6;

const threadText = ({ participants, jiraKey, subject }: ThreadSummary): string =>
  [participants[0]?.name ?? '', jiraKey ?? '', subject].join(' ');

export const useThreadMatches = (query: string, searched: boolean): readonly ThreadSummary[] => {
  const queryClient = useQueryClient();
  if (!searched || query.trim() === '') {
    return [];
  }
  const unique = new Map<string, ThreadSummary>();
  queryClient
    .getQueriesData<ThreadPage>({ queryKey: queryKeys.threadLists() })
    .forEach(([, page]) => {
      page?.items.forEach((thread) => unique.set(thread.id, thread));
    });
  return bestMatches([...unique.values()], threadText, query)
    .slice(0, MAX_THREADS)
    .map(({ item }) => item);
};
