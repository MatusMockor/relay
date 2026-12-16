import type { MailView } from '@relay/client/mobile';
import type { ListPaging } from '@relay/client/react';
import type { ThreadId, ThreadPage, ThreadSummary } from '@relay/shared';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { type ReactElement, useCallback, useMemo } from 'react';
import { type RefreshControlProps, StyleSheet } from 'react-native';
import { usePrefetchThread } from '../thread/use-prefetch-thread';
import { EmptyLine } from './EmptyLine';
import { ListFooter } from './ListFooter';
import { LIST_MESSAGES, ListState } from './ListState';
import { SwipeableThreadRow } from './SwipeableThreadRow';
import { ThreadRow } from './ThreadRow';
import { useRowAccounts } from './use-row-accounts';
import { useWallClock } from './use-wall-clock';

export interface ThreadRowListProps {
  readonly page: Pick<ThreadPage, 'items'>;
  readonly paging: ListPaging;
  readonly view: MailView | null;
  readonly swipeable: boolean;
  readonly label: string;
  readonly onOpen: (threadId: ThreadId) => void;
  readonly emptyText?: string;
  readonly refreshControl?: ReactElement<RefreshControlProps>;
  readonly footer?: ReactElement;
  readonly compactEmpty?: boolean;
  readonly emptyComponent?: ReactElement;
}

const keyOf = (thread: ThreadSummary): string => thread.id;
const DRAW_DISTANCE = 500;

export function ThreadRowList({
  page,
  paging,
  view,
  swipeable,
  label,
  onOpen,
  emptyText,
  refreshControl,
  footer,
  compactEmpty = false,
  emptyComponent,
}: ThreadRowListProps) {
  const now = useWallClock();
  const accountOf = useRowAccounts();
  const prefetch = usePrefetchThread();
  const extraData = useMemo(
    () => ({ now, view, swipeable, accountOf }),
    [now, view, swipeable, accountOf],
  );
  const renderItem = useCallback<ListRenderItem<ThreadSummary>>(
    ({ item }) =>
      swipeable ? (
        <SwipeableThreadRow
          thread={item}
          now={now}
          account={accountOf(item)}
          onOpen={onOpen}
          onPrefetch={prefetch}
        />
      ) : (
        <ThreadRow
          thread={item}
          now={now}
          view={view}
          account={accountOf(item)}
          onOpen={onOpen}
          onPrefetch={prefetch}
        />
      ),
    [now, view, swipeable, accountOf, onOpen, prefetch],
  );
  const defaultEmpty = compactEmpty ? (
    <EmptyLine text={emptyText ?? LIST_MESSAGES.empty} />
  ) : (
    <ListState kind="empty" message={emptyText} />
  );
  return (
    <FlashList
      testID="thread-list"
      accessibilityLabel={label}
      data={page.items}
      extraData={extraData}
      keyExtractor={keyOf}
      renderItem={renderItem}
      drawDistance={DRAW_DISTANCE}
      contentContainerStyle={
        page.items.length === 0 && !compactEmpty ? styles.emptyContent : undefined
      }
      ListEmptyComponent={emptyComponent ?? defaultEmpty}
      ListFooterComponent={
        <>
          <ListFooter paging={paging} />
          {footer}
        </>
      }
      onEndReached={paging.loadMore}
      onEndReachedThreshold={0.5}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={refreshControl}
    />
  );
}

const styles = StyleSheet.create({
  emptyContent: { flexGrow: 1 },
});
