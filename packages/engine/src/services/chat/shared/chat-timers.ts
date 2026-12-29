export interface ChatTimerHandle {
  cancel(): void;
}

export interface ChatTimers {
  after(delayMs: number, callback: () => void): ChatTimerHandle;
}
