import type { ThreadListParams } from '@relay/client';
import type { MailView } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { ThreadId } from '@relay/shared';
import { useCallback, useMemo } from 'react';
import { RefreshControl } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { FirstSyncState } from './FirstSyncState';
import { ListState } from './ListState';
import { refreshRequestFor } from './refresh-request';
import { ThreadRowList } from './ThreadRowList';
import { useAccountScope } from './use-account-scope';
import { useFirstSync } from './use-first-sync';
import { useInboxList } from './use-inbox-list';
import { usePullToRefresh } from './use-pull-to-refresh';

export interface InboxListProps {
  readonly view: MailView;
  readonly params: ThreadListParams;
}

export function InboxList({ view, params }: InboxListProps) {
  const { page, failed, paging, refetch } = useInboxList(params);
  const { scope } = useAccountScope();
  const request = useMemo(() => refreshRequestFor(view, scope), [view, scope]);
  const { refreshing, refresh } = usePullToRefresh(request, refetch);
  const firstSync = useFirstSync(view);
  const navigation = useNavigation<MainTabNavigation>();
  const open = useCallback(
    (threadId: ThreadId) => {
      navigation.navigate('Thread', { threadId });
    },
    [navigation],
  );
  if (failed) {
    return <ListState kind="error" onRetry={() => void refetch()} />;
  }
  if (page === undefined) {
    return <ListState kind="loading" />;
  }
  return (
    <ThreadRowList
      page={page}
      paging={paging}
      view={view}
      swipeable={view === 'inbox'}
      label="Konverzácie"
      onOpen={open}
      emptyComponent={firstSync ? <FirstSyncState /> : undefined}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.fg2} />
      }
    />
  );
}
