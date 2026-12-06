import type { AccountScope } from '@relay/client';
import { shownTaskThreads } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { ThreadSummary } from '@relay/shared';
import { useCallback, useMemo } from 'react';
import { useAppServices } from '../../app/app-services';
import type { MainTabNavigation } from '../../navigation/routes';
import { ListState } from '../inbox/ListState';
import { useRowAccounts } from '../inbox/use-row-accounts';
import { useWallClock } from '../inbox/use-wall-clock';
import { appCompletions } from './completions';
import { PriorityLists } from './PriorityLists';
import { TaskRow } from './TaskRow';
import { useAppCompleteThread } from './use-app-complete-thread';
import { useFillVisibleRows } from './use-fill-visible-rows';
import { useTapPause } from './use-tap-pause';
import { useTaskThreads } from './use-task-threads';

export function TaskList({ scope }: { readonly scope: AccountScope }) {
  const navigation = useNavigation<MainTabNavigation>();
  const { page, failed, paging, retry } = useTaskThreads(scope);
  const phases = appCompletions.usePhases((current) => current);
  const complete = useAppCompleteThread();
  const { now: clock } = useAppServices();
  const taps = useTapPause(clock);
  const now = useWallClock();
  const accountOf = useRowAccounts();
  const threads = useMemo(
    () => (page === undefined ? [] : shownTaskThreads(page.items, phases)),
    [page, phases],
  );
  useFillVisibleRows(threads.length, page === undefined ? null : paging);
  const open = useCallback(
    (thread: ThreadSummary) => {
      if (taps.paused()) {
        return;
      }
      navigation.navigate('Thread', { threadId: thread.id, origin: 'tasks' });
    },
    [navigation, taps],
  );
  const finish = useCallback(
    (thread: ThreadSummary) => {
      if (taps.paused()) {
        return;
      }
      taps.pause();
      complete(thread);
    },
    [taps, complete],
  );
  if (failed) {
    return <ListState kind="error" message="Úlohy sa nepodarilo načítať" onRetry={retry} />;
  }
  if (page === undefined) {
    return <ListState kind="loading" message="Načítavam úlohy..." />;
  }
  return (
    <PriorityLists
      threads={threads}
      paging={paging}
      renderRow={(thread) => (
        <TaskRow
          thread={thread}
          now={now}
          account={accountOf(thread)}
          busy={phases.has(thread.id)}
          onOpen={open}
          onComplete={finish}
        />
      )}
    />
  );
}
