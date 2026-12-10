import type { ThreadAction, ThreadId, ThreadSummary } from '@relay/shared';
import { describeWhen } from '../../lib/dates';
import { startActionRun } from '../../mobile/action-runs';
import { subjectWithKeyOf } from '../../mobile/thread-subject';
import type { ToastAction } from '../../mobile/toast-list';
import type { ToastSink } from '../../mobile/toast-sink';
import { type MailActionType, undoActionOf } from '../../mobile/undo-action';
import { describeError } from '../errors';
import { useClient } from './client-context';
import { useThreadAction } from './use-thread-action';

type MailAction = Extract<ThreadAction, { readonly type: MailActionType }>;

export interface MailActions {
  readonly done: (thread: ThreadSummary) => void;
  readonly remind: (thread: ThreadSummary, at: Date) => void;
  readonly returnToInbox: (thread: ThreadSummary) => void;
  readonly trash: (thread: ThreadSummary) => void;
  readonly restoreUnread: (before: ThreadSummary) => Promise<void>;
}

export interface MailActionsDeps {
  readonly toasts: ToastSink;
  readonly now: () => Date;
  readonly busy: (threadId: ThreadId) => boolean;
  readonly describeFailure?: (error: unknown) => string;
}

const UNDO_LABEL = 'Späť';
const REMINDER_PASSED = 'Čas pripomienky už uplynul, mail zostal v Doručenej pošte';

export const useMailActions = ({
  toasts,
  now,
  busy,
  describeFailure = describeError,
}: MailActionsDeps): MailActions => {
  const client = useClient();
  const { mutateAsync } = useThreadAction();

  const send = async (
    threadId: ThreadId,
    action: ThreadAction,
    showError: (message: string) => void = toasts.show,
  ): Promise<boolean> => {
    try {
      await mutateAsync({ threadId, action });
      return true;
    } catch (error) {
      showError(describeFailure(error));
      return false;
    }
  };

  const restoreUnread = async ({ id }: ThreadSummary): Promise<void> => {
    await send(id, { type: 'markUnread' }, toasts.showLater);
  };

  const apply = (before: ThreadSummary, action: MailAction, message: string): void => {
    const run = startActionRun(client, before.id, action.type, busy);
    if (run === null) {
      return;
    }
    const currentUndo = () => undoActionOf(before, action.type, now());
    const undoable = currentUndo() !== null;
    const showFailure = (error: string): void => {
      toasts.close(card);
      toasts.show(error);
    };
    const applied = send(before.id, action, showFailure).finally(run.allowRepeat);
    run.track(applied);
    const revert = async (): Promise<void> => {
      run.allowRepeat();
      if (!(await applied) || !run.isLatest()) {
        return;
      }
      const undo = currentUndo();
      if (undo === null) {
        toasts.show(REMINDER_PASSED);
        return;
      }
      const reverted = await send(before.id, undo);
      if (!reverted || !before.unread || !run.isLatest()) {
        return;
      }
      await restoreUnread(before);
    };
    const undoButton: ToastAction = {
      label: UNDO_LABEL,
      about: `${message}, ${subjectWithKeyOf(before)}`,
      run: () => {
        run.track(revert());
      },
    };
    const card = toasts.show(message, {
      key: before.id,
      action: undoable ? undoButton : undefined,
    });
  };

  return {
    done: (thread) => {
      apply(thread, { type: 'done' }, 'Hotovo');
    },
    remind: (thread, at) => {
      const message = `Pripomenie sa ${describeWhen(at, now()).phrase}`;
      apply(thread, { type: 'remind', at: at.toISOString() }, message);
    },
    returnToInbox: (thread) => {
      const type = thread.state === 'reminder' ? 'cancelReminder' : 'undone';
      apply(thread, { type }, 'Vrátené do Doručenej pošty');
    },
    trash: (thread) => {
      apply(thread, { type: 'trash' }, 'Presunuté do koša');
    },
    restoreUnread,
  };
};
