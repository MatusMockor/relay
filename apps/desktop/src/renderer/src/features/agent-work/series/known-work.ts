import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';

export interface KnownWork {
  readonly overview: AgentOverview;
  readonly sources: readonly AgentSourceKind[];
  readonly waiting: readonly AgentRun[];
}
