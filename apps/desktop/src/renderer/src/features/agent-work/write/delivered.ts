import type { AgentWorkEntry } from '@relay/shared';

export const wasDelivered = (entries: readonly AgentWorkEntry[], requestKey: string): boolean =>
  entries.some((entry) => entry.kind === 'message' && entry.requestKey === requestKey);
