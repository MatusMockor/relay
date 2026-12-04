import type { CoreConnection } from '@relay/mobile-core';
import { z } from 'zod';
import type { CoreRuntime } from '../core/core-runtime-setting';
import type { MobilePlatform } from '../core/mobile-platform';
import { startWorkerCore } from '../core/start-worker-core';

export type CoreTransport = (platform: MobilePlatform) => CoreConnection;

const InProcessStarterSchema = z.object({
  startInProcessCore: z.custom<CoreTransport>((value) => typeof value === 'function'),
});

const startInProcessCoreOnFirstUse: CoreTransport = (platform) =>
  InProcessStarterSchema.parse(require('../core/start-in-process-core')).startInProcessCore(
    platform,
  );

export const CORE_TRANSPORTS: Readonly<Record<CoreRuntime, CoreTransport>> = {
  worker: startWorkerCore,
  'in-process': startInProcessCoreOnFirstUse,
};
