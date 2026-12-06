import { useNavigation } from '@react-navigation/native';
import type { ThreadId } from '@relay/shared';
import { useCallback } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { ListState } from '../inbox/ListState';
import { ThreadRowList } from '../inbox/ThreadRowList';
import { useLocalSearch } from './use-local-search';

export interface SearchResultsProps {
  readonly text: string;
  readonly query: string | null;
}

const SEARCHING = 'Hľadám...';

export function SearchResults({ text, query }: SearchResultsProps) {
  const navigation = useNavigation<MainTabNavigation>();
  const { page, failed, paging, key, retry } = useLocalSearch(query);
  const open = useCallback(
    (threadId: ThreadId) => {
      Keyboard.dismiss();
      navigation.navigate('Thread', { threadId, origin: 'search' });
    },
    [navigation],
  );
  if (text.trim() === '') {
    return (
      <View style={styles.hint}>
        <Text style={styles.message}>Hľadaj podľa odosielateľa alebo predmetu.</Text>
      </View>
    );
  }
  if (failed) {
    return <ListState kind="error" message="Hľadanie zlyhalo" onRetry={retry} />;
  }
  if (page === undefined) {
    return <ListState kind="loading" message={SEARCHING} />;
  }
  return (
    <ThreadRowList
      key={key}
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

const styles = StyleSheet.create({
  hint: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { ...typography.body, color: palette.fg2, textAlign: 'center' },
});
