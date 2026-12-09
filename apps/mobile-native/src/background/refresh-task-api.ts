export type RefreshScheduleResult =
  | 'scheduled'
  | 'unavailable'
  | 'too_many'
  | 'not_permitted'
  | 'failed';

export interface StartedRefresh {
  readonly id: string;
  readonly elapsedMs: number;
}

export type StartedListener = (started: StartedRefresh) => void;

export type RefreshListener = (id: string) => void;

export interface RefreshTaskApi {
  onStarted(listener: StartedListener): () => void;
  onExpired(listener: RefreshListener): () => void;
  takePending(): StartedRefresh | null;
  finish(id: string, success: boolean): Promise<boolean>;
  schedule(minutes: number): Promise<RefreshScheduleResult>;
  readonly simulateForTesting?: (delayMs: number) => Promise<void>;
}
