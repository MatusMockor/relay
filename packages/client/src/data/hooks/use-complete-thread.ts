import type { ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { runningActionOf } from '../../mobile/action-runs';
import type { CompletionStore } from '../../mobile/completion-store';
import { subjectWithKeyOf } from '../../mobile/thread-subject';
import type { ToastSink } from '../../mobile/toast-sink';
import {
  type ChangeResult,
  completeThread,
  type CompletionGateway,
  revertChange,
  type ThreadChange,
} from '../../rules/task-completion';
import { listOpenThreadTasks } from '../../rules/thread-open-tasks';
import { describeError } from '../errors';
import { useClient } from './client-context';
import { refreshMail } from './refresh-mail';
import { findKnownThread } from './thread-cache';
import { useMailActions } from './use-mail-actions';
import { useThreadAction } from './use-thread-action';

export interface CompleteThreadDeps {
  readonly toasts: ToastSink;
  readonly completions: CompletionStore;
  readonly now: () => Date;
  readonly describeFailure?: (error: unknown) => string;
}

const UNDO_LABEL = 'Späť';
const DONE = 'Hotovo';
const NOTHING: ThreadChange = { closed: [], moved: false };

const isEmpty = ({ closed, moved }: ThreadChange): boolean => closed.length === 0 && !moved;

const settledThread = (thread: ThreadSummary, known: ThreadSummary | null): ThreadSummary => {
  if (known === null) {
    return thread;
  }
  const { unread, state, remindAt } = known;
  return { ...thread, unread, state, remindAt };
};

export const useCompleteThread = ({
  toasts,
  completions,
  now,
  describeFailure = describeError,
}: CompleteThreadDeps): ((thread: ThreadSummary) => void) => {
  const client = useClient();
  const queryClient = useQueryClient();
  const { mutateAsync } = useThreadAction();
  const { restoreUnread } = useMailActions({
    toasts,
    now,
    busy: completions.isBusy,
    describeFailure,
  });

  return (thread) => {
    const { id } = thread;
    if (completions.isBusy(id)) {
      return;
    }
    const gateway: CompletionGateway = {
      openTasks: (threadId) => listOpenThreadTasks(client, threadId),
      setTaskState: (task, state) => client.updateTask(task.id, { state }),
      applyThread: (action) => mutateAsync({ threadId: id, action }),
      now: () => now().getTime(),
    };
    let before = thread;
    let left = NOTHING;
    let undoWanted = false;

    const report = ({ change, failure }: ChangeResult): void => {
      left = change;
      refreshMail(queryClient, id);
      if (failure === null) {
        return;
      }
      const message = describeFailure(failure.error);
      if (undoWanted || isEmpty(change)) {
        toasts.closeOf(id);
        toasts.show(message);
        return;
      }
      offerUndo(message);
    };

    const revert = async (): Promise<void> => {
      const { moved } = left;
      undoWanted = false;
      completions.setPhase(id, 'undoing');
      report(await revertChange(gateway, before, left));
      if (!moved || left.moved || !before.unread) {
        return;
      }
      await restoreUnread(before);
      refreshMail(queryClient, id);
    };

    const finish = async (): Promise<void> => {
      while (undoWanted && !isEmpty(left)) {
        await revert();
      }
      completions.setPhase(id, null);
    };

    const offerUndo = (message: string): void => {
      toasts.show(message, {
        key: id,
        action: {
          label: UNDO_LABEL,
          about: `${DONE}, ${subjectWithKeyOf(thread)}`,
          run: () => {
            undoWanted = true;
            if (completions.isBusy(id)) {
              return;
            }
            void finish();
          },
        },
      });
    };

    const complete = async (): Promise<void> => {
      const older = runningActionOf(client, id);
      if (older !== null) {
        await older;
        before = settledThread(thread, findKnownThread(queryClient, id));
      }
      report(await completeThread(gateway, before));
      await finish();
    };

    completions.setPhase(id, 'completing');
    offerUndo(DONE);
    void complete();
  };
};
