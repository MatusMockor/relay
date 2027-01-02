import type { AgentWorkRetry } from '@relay/shared/domain';
import { finishedStateOf } from '../paperclip-endings';
import { isClosed, type PaperclipTask } from './paperclip-task';
import type { PaperclipTaskRun } from './paperclip-work-schemas';
import { isAvailable } from './responsible-agent';

const UNSAFE_FAILURES = new Set(['native_session_cleanup_quarantined']);
const RETRY_LABEL = 'Skúsiť znova';

export const lastRunOf = ({ issue, runs }: PaperclipTask): PaperclipTaskRun | null =>
  runs.find(({ contextIssueId = issue.id }) => contextIssueId === issue.id) ?? null;

const canWork = ({ agents }: PaperclipTask, agentId: string): boolean =>
  agents.some((agent) => agent.id === agentId && isAvailable(agent) && agent.status !== 'paused');

export const retryableRunOf = (task: PaperclipTask): PaperclipTaskRun | null => {
  const last = lastRunOf(task);
  if (last === null || finishedStateOf(last.status) !== 'failed') {
    return null;
  }
  if (isClosed(task.issue) || task.liveRuns.length > 0) {
    return null;
  }
  const isOwn = task.issue.assigneeAgentId === last.agentId && canWork(task, last.agentId);
  return isOwn && !UNSAFE_FAILURES.has(last.errorCode ?? '') ? last : null;
};

export const retryOf = (task: PaperclipTask): AgentWorkRetry | null => {
  const run = retryableRunOf(task);
  return run === null ? null : { key: run.runId, label: RETRY_LABEL };
};
