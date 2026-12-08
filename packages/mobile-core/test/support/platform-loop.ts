import { StructuredLogger, systemClock, systemTimers, type Timers } from '@relay/local-runtime';
import { createInProcessChannelPair } from '../../src/channel/in-process-channel';
import { PlatformCalls } from '../../src/core/platform-calls';
import type { FromCore } from '../../src/protocol/from-core';
import type { PlatformCall } from '../../src/protocol/platform-call';
import { readToCore } from '../../src/protocol/read-to-core';
import type { ToCore } from '../../src/protocol/to-core';
import { connectCore } from '../../src/rn/connect-core';
import type { PlatformServices } from '../../src/rn/platform-host';
import { RecordingSockets } from './recording-sockets';

export interface PlatformLoop {
  readonly calls: PlatformCalls;
  readonly posted: PlatformCall[];
  readonly results: number[];
}

export const startPlatformLoop = (
  platform: PlatformServices,
  timers: Timers = systemTimers,
): PlatformLoop => {
  const pair = createInProcessChannelPair<FromCore, ToCore>({ clone: structuredClone });
  const posted: PlatformCall[] = [];
  const results: number[] = [];
  const calls = new PlatformCalls(
    (message) => {
      if (message.type === 'platform.call') {
        posted.push(message.call);
      }
      pair.core.post(message);
    },
    { timers, logger: new StructuredLogger([], systemClock) },
  );
  pair.core.onMessage((raw) => {
    const reading = readToCore(raw);
    if (reading.kind === 'message' && reading.message.type === 'platform.result') {
      results.push(reading.message.id);
      calls.settle(reading.message.id, reading.message.result);
    }
  });
  connectCore({
    channel: pair.app,
    platform,
    sockets: new RecordingSockets(),
    log: () => undefined,
  });
  return { calls, posted, results };
};
