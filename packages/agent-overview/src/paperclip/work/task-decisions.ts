import type { PaperclipDecision, PaperclipTaskIssue } from './paperclip-work-schemas';

export const DECISION_PAGE = 100;

export interface TaskDecisions {
  readonly open: readonly PaperclipDecision[];
  readonly isComplete: boolean;
}

export const decisionsOf = (
  { id }: PaperclipTaskIssue,
  listed: readonly PaperclipDecision[],
): TaskDecisions => ({
  open: listed.filter(({ originIssueId }) => originIssueId === id),
  isComplete: listed.length < DECISION_PAGE,
});
