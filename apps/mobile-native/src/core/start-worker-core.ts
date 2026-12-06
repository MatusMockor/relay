import type { CoreConnection } from '@relay/mobile-core';
import {
  createWorkletRuntime,
  scheduleOnRuntime,
  type WorkletRuntime,
} from 'react-native-worklets';
import { installWorkerGlue } from '../../modules/relay-worker-glue';
import { connectAppSide } from './connect-app-side';
import { e2eCoreOptions } from './e2e-core-options';
import type { MobilePlatform } from './mobile-platform';
import { installWorkerEnvironment, workerMain } from './worker-entry';
import { createWorkerAppChannel } from './worklets-channel';

interface AppLifetimeWorker {
  readonly runtime: WorkletRuntime;
  glued: boolean;
}

let appLifetimeWorker: AppLifetimeWorker | undefined;

const gluedWorkerRuntime = (): WorkletRuntime => {
  appLifetimeWorker ??= { runtime: createWorkletRuntime({ name: 'relay-core' }), glued: false };
  if (!appLifetimeWorker.glued) {
    installWorkerGlue(appLifetimeWorker.runtime);
    appLifetimeWorker.glued = true;
  }
  return appLifetimeWorker.runtime;
};

export const startWorkerCore = (platform: MobilePlatform): CoreConnection => {
  const runtime = gluedWorkerRuntime();
  const app = createWorkerAppChannel(runtime);
  const connection = connectAppSide(app.channel, platform);
  scheduleOnRuntime(runtime, installWorkerEnvironment);
  scheduleOnRuntime(runtime, workerMain, app.receive, e2eCoreOptions());
  return connection;
};
