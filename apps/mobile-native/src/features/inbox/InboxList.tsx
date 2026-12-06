import type { ThreadListParams } from '@relay/client';
import type { MailView } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { ThreadId, ThreadSummary } from '@relay/shared';
import { useCallback } from 'react';
import { FlatList, type ListRenderItem, RefreshControl, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { ListFooter } from './ListFooter';
import { ListState } from './ListState';
import { SwipeableThreadRow } from './SwipeableThreadRow';
import { ThreadRow } from './ThreadRow';
import { useInboxList } from './use-inbox-list';
import { usePullToRefresh } from './use-pull-to-refresh';
import { useRowAccounts } from './use-row-accounts';
import { useWallClock } from './use-wall-clock';

export interface InboxListProps {
  readonly view: MailView;
  readonly params: ThreadListParams;
}

const keyOf = (thread: ThreadSummary): string => thread.id;

export function InboxList({ view, params }: InboxListProps) {
  const { page, failed, paging, refetch } = useInboxList(params);
  const { refreshing, refresh } = usePullToRefresh(refetch);
  const insets = useSafeAreaInsets();
  const now = useWallClock();
  const accountOf = useRowAccounts();
  const navigation = useNavigation<RootNavigation>();
  const open = useCallback(
    (threadId: ThreadId) => {
      navigation.navigate('Thread', { threadId });
    },
    [navigation],
  );
  const renderItem = useCallback<ListRenderItem<ThreadSummary>>(
    ({ item }) =>
      view === 'inbox' ? (
        <SwipeableThreadRow thread={item} now={now} account={accountOf(item)} onOpen={open} />
      ) : (
        <ThreadRow thread={item} now={now} view={view} account={accountOf(item)} onOpen={open} />
      ),
    [now, view, accountOf, open],
  );
  if (failed) {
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

const styles = StyleSheet.create({
  emptyContent: { flexGrow: 1 },
});
