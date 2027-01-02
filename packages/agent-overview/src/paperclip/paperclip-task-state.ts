import type { AgentRunState } from '@relay/shared/domain';
import { finishedStateOf, isClosedIssue } from './paperclip-endings';
import type { PaperclipBlockerAttention } from './paperclip-schemas';

const BY_WEIGHT: readonly AgentRunState[] = ['needsMe', 'working', 'failed', 'done'];

export interface PaperclipTaskFacts {
  readonly issueStatus: string | null | undefined;
  readonly isWaiting: boolean;
  readonly live: readonly AgentRunState[];
  readonly lastRun: string | null | undefined;
  readonly isHeld: boolean;
}

export const isBlockedOnOwner = ({
  status,
  blockerAttention,
}: {
  readonly status?: string | null | undefined;
  readonly blockerAttention?: PaperclipBlockerAttention;
}): boolean =>
  status === 'blocked' &&
  blockerAttention?.state !== 'covered' &&
  blockerAttention?.blockingTreeLive !== true;

export const taskStateOf = (facts: PaperclipTaskFacts): AgentRunState | null => {
  const { issueStatus, isWaiting, live, lastRun, isHeld } = facts;
  if (isWaiting) {
    return 'needsMe';
  }
  if (live.length > 0) {
    return BY_WEIGHT.find((state) => live.includes(state)) ?? 'working';
  }
  if (isClosedIssue(issueStatus)) {
    return 'done';
  }
  const last = finishedStateOf(lastRun ?? '');
  if (last === 'failed' || lastRun === 'cancelled') {
    return last;
  }
  return isHeld ? 'needsMe' : last;
};
