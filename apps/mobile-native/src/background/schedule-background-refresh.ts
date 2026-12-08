import type { RefreshScheduleResult, RefreshTaskApi } from './refresh-task-api';
import { BACKGROUND_REFRESH_MINUTES } from './refresh-timing';

export interface BackgroundRefreshSchedule {
  readonly tasks: Pick<RefreshTaskApi, 'schedule'>;
  readonly log: (line: string) => void;
}

export const scheduleBackgroundRefresh = async ({
  tasks,
  log,
}: BackgroundRefreshSchedule): Promise<void> => {
  const result = await tasks
    .schedule(BACKGROUND_REFRESH_MINUTES)
    .catch((): RefreshScheduleResult => 'failed');
  if (result === 'scheduled') {
    return;
  }
  log(`relay-background-refresh not scheduled: ${result}`);
};
