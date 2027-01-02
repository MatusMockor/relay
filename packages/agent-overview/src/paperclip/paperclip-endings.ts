import type { AgentRunEnding, AgentRunState } from '@relay/shared/domain';

interface FinishedRun {
  readonly state: AgentRunState;
  readonly ending: AgentRunEnding | null;
}

const FINISHED: Readonly<Record<string, FinishedRun>> = {
  succeeded: { state: 'done', ending: 'finished' },
  cancelled: { state: 'done', ending: 'stopped' },
  interrupted: { state: 'done', ending: 'interrupted' },
  failed: { state: 'failed', ending: null },
  timed_out: { state: 'failed', ending: null },
  scheduled_retry: { state: 'working', ending: null },
};

const CLOSED: Readonly<Record<string, AgentRunEnding>> = {
  done: 'finished',
  cancelled: 'cancelled',
};

export const finishedStateOf = (runStatus: string): AgentRunState | null =>
  FINISHED[runStatus]?.state ?? null;

const REFUSED_ADMISSION = 'execution_reconciliation_required';

export const isRefusedRun = ({
  status,
  errorCode,
}: {
  readonly status: string;
  readonly errorCode?: string | null | undefined;
}): boolean => status === 'cancelled' && errorCode === REFUSED_ADMISSION;

export const isClosedIssue = (issueStatus: string | null | undefined): boolean =>
  CLOSED[issueStatus ?? ''] !== undefined;

export const endingOf = (
  issueStatus: string | null | undefined,
  runStatus: string | null,
): AgentRunEnding | null => CLOSED[issueStatus ?? ''] ?? FINISHED[runStatus ?? '']?.ending ?? null;
