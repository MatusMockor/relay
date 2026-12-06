import { useNavigation } from '@react-navigation/native';
import type { ThreadId } from '@relay/shared';
import { useCallback } from 'react';
import { Keyboard } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { ListState } from '../inbox/ListState';
import { ThreadRowList } from '../inbox/ThreadRowList';
import { isServerSectionShown } from './server-outcome';
import { ServerResults } from './ServerResults';
import { useSearchResults } from './use-search-results';

const SEARCHING = 'Hľadám...';

export function LocalResults({ query }: { readonly query: string | null }) {
  const navigation = useNavigation<MainTabNavigation>();
  const results = useSearchResults(query);
  const open = useCallback(
    (threadId: ThreadId) => {
      Keyboard.dismiss();
      navigation.navigate('Thread', { threadId, origin: 'search' });
    },
    [navigation],
  );
  if (results.localStatus === 'failed') {
    return <ListState kind="error" message="Hľadanie zlyhalo" onRetry={results.retryLocal} />;
  }
  if (results.localStatus === 'loading') {
    return <ListState kind="loading" message={SEARCHING} />;
  }
  return (
    <ThreadRowList
      page={{ items: results.local.map(({ thread }) => thread) }}
      paging={results.paging}
      view={null}
      swipeable={false}
      label="Výsledky hľadania"
      emptyText="Nič sme nenašli"
      onOpen={open}
      compactEmpty={isServerSectionShown(results.serverState, results.server)}
      footer={
        <ServerResults
          state={results.serverState}
          results={results.server}
          onOpen={open}
          onRetry={results.retryServer}
        />
      }
    />
  );
}
