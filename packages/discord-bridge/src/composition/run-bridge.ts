import type { EventEmitter } from 'node:events';
import type { Writable } from 'node:stream';
import type { Clock, T3SessionStore } from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import { acquireInstanceLock, type InstanceLock } from '../instance/instance-lock';
import { JsonLineLog } from '../logging';
import { carryConnectionCount } from '../persistence';
import { type StopCause, StopRequest } from '../runtime/stop-request';
import { createBridgeApp } from './create-bridge-app';

export interface RunBridgeOptions {
  readonly config: BridgeConfig;
  readonly clock: Clock;
  readonly output: Writable;
  readonly signals: EventEmitter;
  readonly t3Sessions?: T3SessionStore;
  readonly discordApiUrl?: string | undefined;
  readonly signInAdvice?: string;
}

export const runBridge = async (options: RunBridgeOptions): Promise<StopCause> => {
  const { config, clock, output, signals, t3Sessions, discordApiUrl, signInAdvice } = options;
  const log = new JsonLineLog(output, clock);
  const stopRequest = new StopRequest(signals);
  let lock: InstanceLock | null = null;
  try {
    lock = await acquireInstanceLock([
      ...(config.lockedDirs ?? []),
      config.sharedDir,
      config.dataDir,
    ]);
    await carryConnectionCount(config);
    const app = await createBridgeApp({
      config,
      clock,
      log,
      t3Sessions,
      onFatal: (reason) => {
        stopRequest.stop({ reason, isFatal: true });
      },
      ...(discordApiUrl !== undefined && { discordApiUrl }),
      ...(signInAdvice !== undefined && { signInAdvice }),
    });
    return await app.run(stopRequest.requested);
  } finally {
    lock?.release();
    stopRequest.dispose();
  }
};
