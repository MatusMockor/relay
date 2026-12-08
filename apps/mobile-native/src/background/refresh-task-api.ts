export type RefreshScheduleResult =
  | 'scheduled'
  | 'unavailable'
  | 'too_many'
  | 'not_permitted'
  | 'failed';

export type RefreshListener = (id: string) => void;

export interface RefreshTaskApi {
  onStarted(listener: RefreshListener): () => void;
  onExpired(listener: RefreshListener): () => void;
  takePending(): string | null;
  finish(id: string, success: boolean): Promise<boolean>;
  schedule(minutes: number): Promise<RefreshScheduleResult>;
  readonly simulateForTesting?: (delayMs: number) => Promise<void>;
}
