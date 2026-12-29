export const FINISHED_WINDOW_MS = 48 * 60 * 60_000;

export const isRecent = (updatedAt: string, now: Date): boolean =>
  now.getTime() - Date.parse(updatedAt) <= FINISHED_WINDOW_MS;
