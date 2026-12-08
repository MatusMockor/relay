import { scopeParams, shownTaskThreads } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { useCallback } from 'react';
import { AccountControl } from '../mail/AccountControl';
import { type ArrangeThreads, type RenderItems, ThreadRows } from '../mail/ThreadRows';
import { useAccountScope, useValidScope } from '../mail/use-account-scope';
import { useTapPause } from '../shell/use-tap-guard';
import { completionStore } from '../state/completions';
import { useMobileUi } from '../state/mobile-ui-store';
import { PriorityLists } from './PriorityLists';
import { TaskRow } from './TaskRow';
import { useMobileCompleteThread } from './use-mobile-complete-thread';

const renderLists = (threads: readonly ThreadSummary[], renderItems: RenderItems) => (
  <PriorityLists threads={threads} renderItems={renderItems} />
);

export function TasksScreen() {
  const scope = useValidScope();
  const { accounts } = useAccountScope();
  const openThread = useMobileUi((state) => state.openThread);
  const phases = completionStore.usePhases((phases) => phases);
  const complete = useMobileCompleteThread();
  const { pauseTaps, guardTap } = useTapPause();
  const arrange = useCallback<ArrangeThreads>(
    (threads) => shownTaskThreads(threads, phases),
    [phases],
  );
  return (
    <>
      <header className="m-head">
        <h1>Moje úlohy</h1>
        {accounts.length > 1 ? <AccountControl /> : null}
      </header>
      <div className="m-tasks" onClickCapture={guardTap}>
        <ThreadRows
          params={{ view: 'tasks', ...scopeParams(scope) }}
          emptyText="Žiadne úlohy."
          arrange={arrange}
          renderLists={renderLists}
          renderRow={(thread) => (
            <TaskRow
              thread={thread}
              busy={phases.has(thread.id)}
              onOpen={() => {
                openThread(thread.id, 'tasks');
              }}
              onComplete={() => {
                pauseTaps();
                complete(thread);
              }}
            />
          )}
        />
      </div>
    </>
  );
}
