import { isMe, type PaperclipTask } from './paperclip-task';
import type { PaperclipPrincipal } from './paperclip-work-schemas';

export const STAGE_APPROVAL = 'Schválené.';

const reviewerOf = ({ issue }: PaperclipTask): PaperclipPrincipal | null => {
  const { executionState } = issue;
  if (issue.status !== 'in_review' || executionState?.status !== 'pending') {
    return null;
  }
  return executionState.currentParticipant ?? null;
};

export const isMyStage = (task: PaperclipTask): boolean => {
  const userId = reviewerOf(task)?.userId;
  return userId !== null && userId !== undefined && isMe(task, userId);
};

export const isHeldBySomeoneElse = (task: PaperclipTask): boolean => {
  const holder = reviewerOf(task)?.userId ?? task.issue.assigneeUserId;
  return Boolean(holder) && !isMe(task, holder ?? '');
};

export const isStalledReview = ({ issue }: PaperclipTask): boolean =>
  issue.status === 'in_review' && issue.reviewAttention?.state === 'stalled';

export const isMyReview = (task: PaperclipTask): boolean => {
  const { issue } = task;
  if (issue.status !== 'in_review' || issue.conversationAgentId) {
    return false;
  }
  if (reviewerOf(task) !== null) {
    return isMyStage(task);
  }
  if (isStalledReview(task)) {
    return true;
  }
  return Boolean(issue.assigneeUserId) && isMe(task, issue.assigneeUserId ?? '');
};
