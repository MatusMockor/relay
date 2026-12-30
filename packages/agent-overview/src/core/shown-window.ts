import type { AgentRun, AgentRunState } from '@relay/shared/domain';

const HOUR_MS = 60 * 60_000;

export const FAILED_WINDOW_MS = 14 * 24 * HOUR_MS;

const WINDOW_MS: Readonly<Record<AgentRunState, number>> = {
  needsMe: Number.POSITIVE_INFINITY,
  working: Number.POSITIVE_INFINITY,
  failed: FAILED_WINDOW_MS,
  done: 48 * HOUR_MS,
};

export const isWithinWindow = (
  { state, updatedAt }: Pick<AgentRun, 'state' | 'updatedAt'>,
  now: Date,
): boolean => now.getTime() - Date.parse(updatedAt) <= WINDOW_MS[state];
