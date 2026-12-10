import type { ThreadAction, ThreadState, ThreadSummary } from '@relay/shared';

export type MailActionType = 'done' | 'remind' | 'undone' | 'cancelReminder' | 'trash';

const STATES_BEFORE: Readonly<Record<MailActionType, readonly ThreadState[]>> = {
  done: ['inbox'],
  remind: ['inbox'],
  undone: ['done'],
  cancelReminder: ['reminder'],
  trash: ['inbox', 'reminder', 'done'],
};

const remindAgain = (remindAt: string | null, now: Date): ThreadAction | null =>
  remindAt !== null && Date.parse(remindAt) > now.getTime()
    ? { type: 'remind', at: remindAt }
    : null;

export const undoActionOf = (
  before: ThreadSummary,
  type: MailActionType,
  now: Date,
): ThreadAction | null => {
  if (!STATES_BEFORE[type].includes(before.state)) {
    return null;
  }
  if (type === 'trash') {
    return { type: 'restore' };
  }
  if (type === 'done') {
    return { type: 'undone' };
  }
  if (type === 'remind') {
    return { type: 'cancelReminder' };
  }
  if (type === 'cancelReminder') {
    return remindAgain(before.remindAt, now);
  }
  return { type: before.markedDone === true ? 'done' : 'archive' };
};
