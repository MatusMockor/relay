import type { AgentWorkRetry } from '@relay/shared/domain';
import { byLastEnded, finishedStateOf, isRefusedRun } from '../paperclip-endings';
import { isClosed, type PaperclipTask } from './paperclip-task';
import type { PaperclipTaskRun } from './paperclip-work-schemas';
import { isAvailable } from './responsible-agent';
import { isStrandedBy } from './stranded-task';
import { toRequests } from './task-requests';

const UNSAFE_FAILURES = new Set(['native_session_cleanup_quarantined']);
const RETRY_LABEL = 'Skúsiť znova';

export const lastRunOf = ({ issue, runs }: PaperclipTask): PaperclipTaskRun | null =>
  runs
    .filter((run) => run.contextIssueId === issue.id && !isRefusedRun(run))
    .sort(byLastEnded)
    .at(0) ?? null;

export const needsRecovery = ({ issue, liveRuns }: PaperclipTask): boolean =>
  Boolean(issue.executionBlocker) &&
  issue.executionBlocker?.canContinue !== true &&
  !isClosed(issue) &&
  liveRuns.length === 0;

const waitsForDecision = (task: PaperclipTask): boolean =>
  toRequests(task).length > 0 ||
  !task.decisions.isComplete ||
  task.approvals.some(({ status }) => status === 'revision_requested');

const canStart = (task: PaperclipTask, last: PaperclipTaskRun): boolean =>
  !isClosed(task.issue) &&
  (task.issue.status !== 'blocked' || isStrandedBy(task.issue, last)) &&
  !task.issue.executionBlocker &&
  !task.isPaused &&
  !waitsForDecision(task) &&
  task.liveRuns.length === 0;

const canWork = ({ agents }: PaperclipTask, agentId: string): boolean =>
  agents.some((agent) => agent.id === agentId && isAvailable(agent) && agent.status !== 'paused');

export const retryableRunOf = (task: PaperclipTask): PaperclipTaskRun | null => {
  const last = lastRunOf(task);
  if (last === null || finishedStateOf(last.status) !== 'failed' || !canStart(task, last)) {
    return null;
  }
  const isOwn = task.issue.assigneeAgentId === last.agentId && canWork(task, last.agentId);
  return isOwn && !UNSAFE_FAILURES.has(last.errorCode ?? '') ? last : null;
};

export const retryOf = (task: PaperclipTask): AgentWorkRetry | null => {
  const run = retryableRunOf(task);
  return run === null ? null : { key: run.runId, label: RETRY_LABEL };
};
