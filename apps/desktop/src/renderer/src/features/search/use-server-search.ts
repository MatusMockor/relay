import {
  SERVER_SEARCH_DEBOUNCE_MS,
  type ServerSearchState,
  useServerSearchRequest,
} from '@relay/client/react';
import { useUiStore } from '../../state/ui-store';
import type { SearchFilters } from '../../state/search-filters';
import { serverSearchRequest } from './search-filters';
import { searchKeyOf } from './search-key';
import { useOnline } from './use-online';

export type DesktopServerSearchState = Exclude<ServerSearchState, { readonly status: 'failed' }>;

const searchable = (q: string, filters: SearchFilters): boolean =>
  q !== '' && filters.scope === 'everywhere';

const asDesktop = (state: ServerSearchState, key: string): DesktopServerSearchState => {
  if (state.status === 'idle') {
    return state;
  }
  if (state.status === 'failed') {
    return { status: 'skipped', key, threads: [] };
  }
  return { ...state, key };
};

export const useServerSearch = (
  query: string,
  filters: SearchFilters,
): DesktopServerSearchState => {
  const online = useOnline();
  const scope = useUiStore((state) => state.scope);
  const q = query.trim();
  const key = searchKeyOf(q, filters);
  const state = useServerSearchRequest({
    key: JSON.stringify([key, scope]),
    enabled: searchable(q, filters),
    online,
    request: (requestId) => serverSearchRequest(filters, q, scope, requestId),
    debounceMs: SERVER_SEARCH_DEBOUNCE_MS,
    retry: 0,
  });
  return asDesktop(state, key);
};
