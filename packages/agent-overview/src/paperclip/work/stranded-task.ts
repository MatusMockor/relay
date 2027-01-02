import type { PaperclipTaskIssue, PaperclipTaskRun } from './paperclip-work-schemas';

const STRANDED = 'stranded_assigned_issue';

const waitsForNobody = ({ blockerAttention, unblockDescriptor }: PaperclipTaskIssue): boolean =>
  blockerAttention?.unresolvedBlockerCount === 0 && unblockDescriptor === null;

export const isStrandedBy = (issue: PaperclipTaskIssue, run: PaperclipTaskRun): boolean => {
  const recovery = issue.activeRecoveryAction;
  return (
    issue.status === 'blocked' &&
    recovery?.cause === STRANDED &&
    recovery.evidence?.latestRunId === run.runId &&
    waitsForNobody(issue)
  );
};
