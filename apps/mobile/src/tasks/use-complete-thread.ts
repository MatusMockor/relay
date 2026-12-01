import {
  type ChangeResult,
  completeThread,
  type CompletionGateway,
  describeError,
  listOpenThreadTasks,
  revertChange,
  type ThreadChange,
} from '@relay/client';
import { findKnownThread, useThreadAction } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useDependencies } from '../composition/dependencies-context';
import { runningActionOf } from '../mail/actions/action-runs';
import { refreshMail } from '../mail/actions/refresh-mail';
import { useMailActions } from '../mail/actions/use-mail-actions';
import { isCompletionBusy, setCompletionPhase } from '../state/completion-store';
import { showToast } from '../state/toast-store';

const UNDO_LABEL = 'Späť';
const NOTHING: ThreadChange = { closed: [], moved: false };

const isEmpty = ({ closed, moved }: ThreadChange): boolean => closed.length === 0 && !moved;

export const useCompleteThread = (): ((thread: ThreadSummary) => void) => {
  const { client, now } = useDependencies();
  const queryClient = useQueryClient();
  const { mutateAsync } = useThreadAction();
  const { restoreUnread } = useMailActions();

  return (thread) => {
    const { id } = thread;
    if (isCompletionBusy(id)) {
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
      const message = describeError(failure.error);
      if (undoWanted || isEmpty(change)) {
        showToast(message);
        return;
      }
      offerUndo(message);
    };

    const revert = async (): Promise<void> => {
      const { moved } = left;
      undoWanted = false;
      setCompletionPhase(id, 'undoing');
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
      setCompletionPhase(id, null);
    };

    const offerUndo = (message: string): void => {
      showToast(message, {
        action: {
          label: UNDO_LABEL,
          run: () => {
            undoWanted = true;
            if (isCompletionBusy(id)) {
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
        before = { ...thread, unread: findKnownThread(queryClient, id)?.unread ?? thread.unread };
      }
      report(await completeThread(gateway, before));
      await finish();
    };

    setCompletionPhase(id, 'completing');
    offerUndo('Hotovo');
    void complete();
  };
};
