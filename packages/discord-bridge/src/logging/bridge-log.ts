import type { T3SessionStatus } from '@relay/agent-launch';
import type { DiscordLogEvent, FailureSummary } from '../discord';

export type RuntimeLogEvent =
  | { event: 'bridge-starting' }
  | { event: 'bridge-stopping'; reason: string }
  | { event: 'bridge-stopped' }
  | { event: 'launch-recorded' }
  | { event: 't3-session'; state: T3SessionStatus['state']; expiresAt: string | null }
  | { event: 't3-session-unreadable'; failure: FailureSummary };

export type BridgeLogEvent = DiscordLogEvent | RuntimeLogEvent;

export interface BridgeLog {
  write(event: BridgeLogEvent): void;
}
