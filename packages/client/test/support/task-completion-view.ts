import type { ThreadListParams } from '@relay/client';
import {
  type CompletionPhases,
  type CompletionStore,
  shownTaskThreads,
  type ToastStore,
} from '@relay/client/mobile';
import {
  type MailActions,
  useCompleteThread,
  useMailActions,
  useRealtimeSync,
  useThreadList,
} from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';

export interface ViewDeps {
  readonly toasts: ToastStore;
  readonly completions: CompletionStore;
  readonly now: () => Date;
}

export interface CompletionView {
  readonly complete: (thread: ThreadSummary) => void;
  readonly mail: MailActions;
  readonly phases: CompletionPhases;
  readonly shown: readonly ThreadSummary[] | undefined;
}

export const useCompletionView = (
  { toasts, completions, now }: ViewDeps,
  scope: Pick<ThreadListParams, 'accountId'>,
): CompletionView => {
  useRealtimeSync();
  useThreadList({ view: 'inbox' });
  const tasks = useThreadList({ view: 'tasks', ...scope });
  const phases = completions.usePhases((current) => current);
  const complete = useCompleteThread({ toasts, completions, now });
  const mail = useMailActions({ toasts, now, busy: completions.isBusy });
  return {
    complete,
    mail,
    phases,
    shown: tasks.data === undefined ? undefined : shownTaskThreads(tasks.data.items, phases),
  };
};
