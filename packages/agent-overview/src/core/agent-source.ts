import type { AgentRun, AgentSourceKind } from '@relay/shared/domain';

export interface AgentSourceReading {
  readonly runs: AgentRun[];
  readonly detail: string | null;
  readonly limited?: boolean;
}

export interface AgentSource {
  readonly kind: AgentSourceKind;
  read(signal: AbortSignal): Promise<AgentSourceReading>;
  readActive?(signal: AbortSignal): Promise<AgentSourceReading>;
  release?(): void;
}
