export interface LogFields {
  readonly applicationId?: string;
  readonly userId?: string;
  readonly interactionId?: string;
  readonly containerId?: string;
  readonly draftId?: string;
  readonly requestKey?: string;
  readonly environmentId?: string;
  readonly projectId?: string;
  readonly threadId?: string;
  readonly action?: string;
  readonly status?: string;
  readonly reason?: string;
  readonly signal?: string;
  readonly error?: string;
  readonly errorCode?: string | number;
  readonly count?: number;
  readonly durationMs?: number;
}

export type LogLevel = 'info' | 'warn' | 'error';

export interface BridgeLogger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}
