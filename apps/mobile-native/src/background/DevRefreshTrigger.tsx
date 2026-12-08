import { nativeRefreshTasks } from '../../modules/relay-worker-glue/refresh-tasks';
import { Button } from '../ui/Button';
import type { RefreshTaskApi } from './refresh-task-api';

export const DEV_REFRESH_DELAY_MS = 10_000;

export interface DevRefreshTriggerProps {
  readonly api?: Pick<RefreshTaskApi, 'simulateForTesting'>;
}

export function DevRefreshTrigger({ api = nativeRefreshTasks }: DevRefreshTriggerProps) {
  const simulate = api.simulateForTesting;
  if (simulate === undefined) {
    return null;
  }
  return (
    <Button
      label="Spustiť synchronizáciu na pozadí o 10 s"
      variant="quiet"
      onPress={() => {
        void simulate(DEV_REFRESH_DELAY_MS);
      }}
    />
  );
}
