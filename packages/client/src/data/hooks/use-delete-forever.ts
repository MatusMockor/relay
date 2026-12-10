import type { ThreadDeletion, ThreadId, ThreadSummary } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { startActionRun } from '../../mobile/action-runs';
import { deleteForeverFailureOf } from '../../mobile/delete-forever-failure';
import { DELETE_FOREVER_PROGRESS, deletedForeverText } from '../../mobile/delete-forever-texts';
import type { ToastSink } from '../../mobile/toast-sink';
import { useClient } from './client-context';
import { refetchMail, settleDeletion } from './delete-forever-cache';
import { serializedThreadAction } from './thread-action-queue';

export type DeleteForever = (thread: ThreadSummary) => void;

export interface DeleteForeverDeps {
  readonly toasts: ToastSink;
  readonly busy: (threadId: ThreadId) => boolean;
  readonly describeFailure?: (error: unknown) => string;
  readonly gone?: (threadId: ThreadId) => void;
}

const nothing = (): void => undefined;

export const useDeleteForever = ({
  toasts,
  busy,
  describeFailure = deleteForeverFailureOf,
  gone = nothing,
}: DeleteForeverDeps): DeleteForever => {
  const client = useClient();
  const queryClient = useQueryClient();

  return (thread) => {
    const run = startActionRun(client, thread.id, 'deleteForever', busy);
    if (run === null) {
      return;
    }
    const progress = toasts.show(DELETE_FOREVER_PROGRESS, {
      key: thread.id,
      pinned: true,
      durationMs: null,
    });
    const succeeded = (deletion: ThreadDeletion): void => {
      settleDeletion(queryClient, deletion, gone);
      toasts.close(progress);
      toasts.show(deletedForeverText(deletion));
    };
    const failed = (error: unknown): void => {
      toasts.close(progress);
      toasts.show(describeFailure(error), { key: thread.id, pinned: true });
    };
    const work = serializedThreadAction(client, thread.id, () =>
      client.deleteThreadForever(thread.id),
    )
      .then(succeeded, failed)
      .finally(() => {
        run.allowRepeat();
        refetchMail(queryClient);
      });
    run.track(work);
  };
};
