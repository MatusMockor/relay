import { describeError, describeWhen } from '@relay/client';
import { subjectWithKeyOf } from '@relay/client/mobile';
import { useThreadAction } from '@relay/client/react';
import type { ThreadAction, ThreadId, ThreadSummary } from '@relay/shared';
import { useDependencies } from '../../composition/dependencies-context';
import { closeToast, showToast, showToastLater } from '../../state/toast-store';
import type { ToastAction } from '../../state/toast-list';
import { startActionRun } from './action-runs';
import { type MailActionType, undoActionOf } from './undo-action';

type MailAction = Extract<ThreadAction, { readonly type: MailActionType }>;

export interface MailActions {
  readonly done: (thread: ThreadSummary) => void;
  readonly remind: (thread: ThreadSummary, at: Date) => void;
  readonly returnToInbox: (thread: ThreadSummary) => void;
  readonly restoreUnread: (before: ThreadSummary) => Promise<void>;
}

const UNDO_LABEL = 'Späť';
const REMINDER_PASSED = 'Čas pripomienky už uplynul, mail zostal v Doručenej pošte';

export const useMailActions = (): MailActions => {
  const { client, now } = useDependencies();
  const { mutateAsync } = useThreadAction();

  const send = async (
    threadId: ThreadId,
    action: ThreadAction,
    showError: (message: string) => void = showToast,
  ): Promise<boolean> => {
    try {
      await mutateAsync({ threadId, action });
      return true;
    } catch (error) {
      showError(describeError(error));
      return false;
    }
  };

  const restoreUnread = async ({ id }: ThreadSummary): Promise<void> => {
    await send(id, { type: 'markUnread' }, showToastLater);
  };

  const apply = (before: ThreadSummary, action: MailAction, message: string): void => {
    const run = startActionRun(client, before.id, action.type);
    if (run === null) {
      return;
    }
    const currentUndo = () => undoActionOf(before, action.type, now());
    const undoable = currentUndo() !== null;
    const showFailure = (error: string): void => {
      closeToast(card);
      showToast(error);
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
        showToast(REMINDER_PASSED);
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
    const card = showToast(message, { key: before.id, action: undoable ? undoButton : undefined });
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
    restoreUnread,
  };
};
