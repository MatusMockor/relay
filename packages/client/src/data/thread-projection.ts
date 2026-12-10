import {
  type LabelId,
  type MailboxRole,
  type ThreadAction,
  type ThreadSummary,
} from '@relay/shared';

export interface ProjectionHint {
  readonly targetRole?: MailboxRole;
  readonly labelId?: LabelId;
}

const projectMove = (thread: ThreadSummary, hint: ProjectionHint): ThreadSummary => ({
  ...thread,
  state: hint.targetRole === 'inbox' ? 'inbox' : 'done',
  markedDone: hint.targetRole !== 'inbox' && thread.markedDone === true,
  remindAt: null,
  labelIds:
    hint.labelId === undefined ? thread.labelIds : [...new Set([...thread.labelIds, hint.labelId])],
});

export const projectThreadAction = (
  thread: ThreadSummary,
  action: ThreadAction,
  hint: ProjectionHint = {},
): ThreadSummary => {
  if (action.type === 'move') {
    return projectMove(thread, hint);
  }
  if (action.type === 'undoMove') {
    return thread;
  }
  if (action.type === 'done' || action.type === 'archive') {
    return {
      ...thread,
      state: 'done',
      markedDone: action.type === 'done' || thread.markedDone === true,
      unread: false,
      remindAt: null,
    };
  }
  if (
    action.type === 'undone' ||
    action.type === 'restore' ||
    action.type === 'undoTrash' ||
    action.type === 'notSpam' ||
    action.type === 'cancelReminder'
  ) {
    return { ...thread, state: 'inbox', markedDone: false, remindAt: null };
  }
  if (action.type === 'trash') {
    return { ...thread, state: 'trash', unread: false };
  }
  if (action.type === 'reportSpam') {
    return { ...thread, state: 'spam' };
  }
  if (action.type === 'markRead' || action.type === 'markUnread') {
    return { ...thread, unread: action.type === 'markUnread' };
  }
  if (action.type === 'remind') {
    return { ...thread, state: 'reminder', markedDone: false, remindAt: action.at, unread: false };
  }
  if (action.type === 'addLabel') {
    return { ...thread, labelIds: [...new Set([...thread.labelIds, action.labelId])] };
  }
  return { ...thread, labelIds: thread.labelIds.filter((id) => id !== action.labelId) };
};
