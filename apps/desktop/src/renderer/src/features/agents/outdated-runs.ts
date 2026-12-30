import type { AgentRun, AgentSourceSnapshot } from '@relay/shared';

export const isOutdated = ({ outdatedSince }: AgentRun): boolean => outdatedSince !== undefined;

export const hasOutdatedRuns = ({ runs }: AgentSourceSnapshot): boolean => runs.some(isOutdated);
