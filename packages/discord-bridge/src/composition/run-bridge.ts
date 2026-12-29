import type { EventEmitter } from 'node:events';
import type { Writable } from 'node:stream';
import type { Clock } from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import { JsonLineLog } from '../logging';
import { type StopCause, StopRequest } from '../runtime/stop-request';
import { createBridgeApp } from './create-bridge-app';

export interface RunBridgeOptions {
  readonly config: BridgeConfig;
  readonly clock: Clock;
  readonly output: Writable;
  readonly signals: EventEmitter;
  readonly discordApiUrl?: string | undefined;
}

export const runBridge = async (options: RunBridgeOptions): Promise<StopCause> => {
  const { config, clock, output, signals, discordApiUrl } = options;
  const log = new JsonLineLog(output, clock);
  const stopRequest = new StopRequest(signals);
  try {
    const app = await createBridgeApp({
      config,
      clock,
      log,
      onFatal: (reason) => {
        stopRequest.stop({ reason, isFatal: true });
      },
      ...(discordApiUrl !== undefined && { discordApiUrl }),
    });
    return await app.run(stopRequest.requested);
  } finally {
    stopRequest.dispose();
  }
};
