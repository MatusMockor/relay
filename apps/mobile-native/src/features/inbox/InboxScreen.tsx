import type { ThreadListParams } from '@relay/client';
import {
  useClient,
  useRealtimeSync,
  useThreadList,
  useThreadListPaging,
} from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { useCallback, useState } from 'react';
import { FlatList, type ListRenderItem, RefreshControl, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { ListFooter } from './ListFooter';
import { ListState } from './ListState';
import { ThreadRow } from './ThreadRow';
import { useWallClock } from './use-wall-clock';

const INBOX: ThreadListParams = { view: 'inbox' };

const keyOf = (thread: ThreadSummary): string => thread.id;

const usePullToRefresh = (afterSync: () => Promise<unknown>) => {
  const client = useClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(() => {
    setRefreshing(true);
    void client
      .syncNow()
      .then(afterSync)
      .catch(() => undefined)
      .finally(() => {
        setRefreshing(false);
      });
  }, [client, afterSync]);
  return { refreshing, refresh };
};

function InboxList() {
  const list = useThreadList(INBOX);
  const refetch = list.refetch;
  const { refreshing, refresh } = usePullToRefresh(refetch);
  const page = list.isPlaceholderData ? undefined : list.data;
  const paging = useThreadListPaging(INBOX, page);
  const insets = useSafeAreaInsets();
  const now = useWallClock();
  const renderItem = useCallback<ListRenderItem<ThreadSummary>>(
    ({ item }) => <ThreadRow thread={item} now={now} />,
    [now],
  );
  if (page === undefined && list.isError) {
    return <ListState kind="error" onRetry={() => void refetch()} />;
  }
  if (page === undefined) {
    return <ListState kind="loading" />;
  }
  return (
    <FlatList
      testID="thread-list"
      accessibilityLabel="Konverzácie"
      data={page.items}
      keyExtractor={keyOf}
      renderItem={renderItem}
      contentContainerStyle={[
        { paddingBottom: insets.bottom },
        page.items.length === 0 ? styles.emptyContent : null,
      ]}
      ListEmptyComponent={<ListState kind="empty" />}
      ListFooterComponent={<ListFooter paging={paging} />}
      onEndReached={paging.loadMore}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.fg2} />
      }
    />
  );
}

export function InboxScreen() {
  useRealtimeSync();
  return (
    <Screen edges={['top', 'right', 'left']}>
      <Text accessibilityRole="header" style={styles.title}>
        Doručená pošta
      </Text>
      <InboxList />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    ...typography.title,
    color: palette.fg,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  emptyContent: { flexGrow: 1 },
});
