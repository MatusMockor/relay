import type { DiscordLogEvent, FailureSummary } from '../discord';

export type RuntimeLogEvent =
  | { event: 'bridge-starting' }
  | { event: 'bridge-stopping'; reason: string }
  | { event: 'bridge-stopped' }
  | { event: 't3-session'; state: 'active' | 'missing' | 'expired' | 'expiring' }
  | { event: 't3-session-unreadable'; failure: FailureSummary };

export type BridgeLogEvent = DiscordLogEvent | RuntimeLogEvent;

export interface BridgeLog {
  write(event: BridgeLogEvent): void;
}
