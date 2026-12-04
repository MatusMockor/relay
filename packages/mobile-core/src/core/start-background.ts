import type { Logger } from '@relay/engine';
import type { LocalCore } from '@relay/local-runtime';
import type { RemotePowerEvents } from './core-ports';

export type StopWaitingForResume = () => void;

const NOT_WAITING: StopWaitingForResume = () => undefined;

export const startBackgroundWhenActive = async (
  core: LocalCore,
  power: RemotePowerEvents,
  logger: Logger,
): Promise<StopWaitingForResume> => {
  if (!power.suspended) {
    await core.background.start();
    return NOT_WAITING;
  }
  logger.info('Background work waits for the app to resume');
  const stopWaiting = power.onResume(() => {
    stopWaiting();
    core.background.start().catch((error: unknown) => {
      logger.error('Background work failed to start after resume', { error });
    });
  });
  return stopWaiting;
};
