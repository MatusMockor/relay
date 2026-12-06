import { useNavigation } from '@react-navigation/native';
import type { ThreadId } from '@relay/shared';
import { useCallback } from 'react';
import { Keyboard } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { ListState } from '../inbox/ListState';
import { ThreadRowList } from '../inbox/ThreadRowList';
import { useLocalSearch } from './use-local-search';

const SEARCHING = 'Hľadám...';

export function LocalResults({ query }: { readonly query: string | null }) {
  const navigation = useNavigation<MainTabNavigation>();
  const { page, failed, paging, retry } = useLocalSearch(query);
  const open = useCallback(
    (threadId: ThreadId) => {
      Keyboard.dismiss();
      navigation.navigate('Thread', { threadId, origin: 'search' });
    },
    [navigation],
  );
  if (failed) {
    return <ListState kind="error" message="Hľadanie zlyhalo" onRetry={retry} />;
  }
  if (page === undefined) {
    return <ListState kind="loading" message={SEARCHING} />;
  }
  return (
    <ThreadRowList
      page={page}
      paging={paging}
      view={null}
      swipeable={false}
      label="Výsledky hľadania"
      emptyText="Nič sme nenašli"
      onOpen={open}
    />
  );
}
