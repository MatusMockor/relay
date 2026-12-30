import type {
  ChatConnectionId,
  ChatSearchAnswer,
  ChatSearchHit,
  SearchChatInput,
} from '@relay/shared';
import { skipToken, useQueries, useQuery } from '@tanstack/react-query';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';

const PROVIDER_RESULTS_FRESH_MS = 60_000;

export type ChatSearchRequest = Omit<SearchChatInput, 'source'>;

export interface ProviderChatSearch {
  readonly connectionId: ChatConnectionId;
  readonly hits: readonly ChatSearchHit[];
  readonly incomplete: boolean;
  readonly pending: boolean;
  readonly error: Error | null;
  readonly retry: () => void;
}

const hitsOf = ({ hits }: ChatSearchAnswer): readonly ChatSearchHit[] => hits;

export const useStoredChatSearch = (request: ChatSearchRequest | null) => {
  const client = useChatClient();
  const active = client === null ? null : request;
  const input = active === null ? null : { ...active, source: 'stored' as const };
  return useQuery({
    queryKey: input === null ? chatKeys.off() : chatKeys.search(input),
    queryFn: client === null || input === null ? skipToken : () => client.searchMessages(input),
    select: hitsOf,
    networkMode: 'always',
    staleTime: 0,
  });
};

export const useProviderChatSearches = (
  request: ChatSearchRequest | null,
  connectionIds: readonly ChatConnectionId[],
): readonly ProviderChatSearch[] => {
  const client = useChatClient();
  const searched = client === null || request === null ? [] : connectionIds;
  const results = useQueries({
    queries: searched.map((connectionId) => {
      const input = { limit: 1, query: '', ...request, connectionId, source: 'provider' as const };
      return {
        queryKey: chatKeys.search(input),
        queryFn: client === null ? skipToken : () => client.searchMessages(input),
        networkMode: 'always' as const,
        staleTime: PROVIDER_RESULTS_FRESH_MS,
        retry: false,
      };
    }),
  });
  return searched.flatMap((connectionId, index) => {
    const result = results[index];
    return result === undefined
      ? []
      : [
          {
            connectionId,
            hits: result.data?.hits ?? [],
            incomplete: result.data?.incomplete ?? false,
            pending: result.isFetching,
            error: result.isFetching ? null : result.error,
            retry: () => {
              void result.refetch();
            },
          },
        ];
  });
};
