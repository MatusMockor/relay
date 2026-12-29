import type { LauncherCatalog, LaunchProjectOption } from '@relay/shared';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';
import { ONCE } from '../source/use-launcher-draft';
import type { Wishes } from './wishes';

export interface CatalogRequest {
  readonly openingId: number;
  readonly environmentId: string | null;
  readonly round: number;
  readonly wanted: Wishes;
}

export interface Catalog {
  readonly data: LauncherCatalog | null;
  readonly version: string;
  readonly loading: boolean;
  readonly error: unknown;
  readonly storeProjects: (projects: LaunchProjectOption[]) => void;
}

export const useCatalog = (
  client: LauncherClient,
  { openingId, environmentId, round, wanted }: CatalogRequest,
): Catalog => {
  const queryClient = useQueryClient();
  const queryKey = ['launcher', 'catalog', openingId, environmentId, round] as const;
  const query = useQuery({
    ...ONCE,
    queryKey,
    queryFn:
      environmentId === null
        ? skipToken
        : () => client.catalog({ environmentId, wanted: [...wanted] }),
  });
  return {
    data: query.isFetching ? null : (query.data ?? null),
    version: [environmentId, round, query.dataUpdatedAt].join(':'),
    loading: query.isFetching,
    error: query.error,
    storeProjects: (projects) => {
      queryClient.setQueryData<LauncherCatalog>(queryKey, (known) =>
        known === undefined ? known : { ...known, projects },
      );
    },
  };
};
