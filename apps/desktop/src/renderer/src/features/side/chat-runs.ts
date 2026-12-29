export interface ChatRun {
  live: boolean;
  stop: (() => void) | null;
}

const runs = new Map<number, ChatRun>();

export const closeRun = (turnId: number): void => {
  const run = runs.get(turnId);
  if (run === undefined) {
    return;
  }
  run.live = false;
  runs.delete(turnId);
};

export const stopRun = (turnId: number): void => {
  const run = runs.get(turnId);
  closeRun(turnId);
  run?.stop?.();
};

export const openRun = (turnId: number): ChatRun => {
  stopRun(turnId);
  const run: ChatRun = { live: true, stop: null };
  runs.set(turnId, run);
  return run;
};
